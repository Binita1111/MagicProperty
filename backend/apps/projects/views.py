from django.contrib.auth import get_user_model
from django.db.models import Q
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.accounts.permissions import IsAdminOrReadOnly
from apps.notifications.models import Notification
from apps.notifications.services import notify

from . import services
from .models import ConstructionProject, ProjectMember, ProjectStage, StageTask, StageTemplate
from .serializers import (
    AddMemberSerializer, MemberSerializer, ProjectDetailSerializer, ProjectSerializer, StageSerializer,
    StageTemplateSerializer, TaskSerializer,
)

User = get_user_model()


def _projects_for(user):
    qs = ConstructionProject.objects.all()
    if user.is_platform_admin:
        return qs
    return qs.filter(Q(owner=user) | Q(members__user=user)).distinct()


@extend_schema(tags=["Projects"])
class StageTemplateViewSet(viewsets.ModelViewSet):
    """The configurable workflow. Admins edit it; everyone logged in can read it."""

    serializer_class = StageTemplateSerializer
    permission_classes = [IsAdminOrReadOnly]
    pagination_class = None

    def get_permissions(self):
        return [IsAuthenticated()] if self.request.method == "GET" else super().get_permissions()

    def get_queryset(self):
        qs = StageTemplate.objects.all()
        u = self.request.user
        return qs if u.is_authenticated and u.is_platform_admin else qs.filter(is_active=True)


@extend_schema(tags=["Projects"])
class ProjectViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAuthenticated]
    filterset_fields = ["status", "district"]
    search_fields = ["title", "description"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return ConstructionProject.objects.none()
        return _projects_for(self.request.user).prefetch_related("stages", "stages__tasks", "members__user")

    def get_serializer_class(self):
        return ProjectDetailSerializer if self.action == "retrieve" else ProjectSerializer

    def perform_create(self, serializer):
        project = serializer.save(owner=self.request.user)
        services.create_stages(project)

    def _owner_only(self, project):
        if services.access_level(self.request.user, project) != "owner":
            raise PermissionDenied("Only the project owner can do this.")

    def perform_update(self, serializer):
        self._owner_only(serializer.instance)
        serializer.save()

    def perform_destroy(self, instance):
        self._owner_only(instance)
        instance.delete()

    @extend_schema(responses=dict)
    @action(detail=True, methods=["get"])
    def progress(self, request, pk=None):
        return Response(services.progress(self.get_object()))

    @extend_schema(request=AddMemberSerializer, responses=MemberSerializer)
    @action(detail=True, methods=["post"])
    def members(self, request, pk=None):
        project = self.get_object()
        self._owner_only(project)
        s = AddMemberSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        user = User.objects.filter(email__iexact=s.validated_data["email"], is_active=True).first()
        if not user or user == project.owner:
            raise ValidationError("No other active user found with that email.")
        m, _ = ProjectMember.objects.update_or_create(project=project, user=user,
                                                      defaults={"role": s.validated_data["role"]})
        notify(user, Notification.Kind.SYSTEM, "You were added to a construction project", project.title,
               related=("project", project.pk))
        return Response(MemberSerializer(m).data, status=201)

    @extend_schema(responses={204: None})
    @action(detail=True, methods=["delete"], url_path=r"members/(?P<user_id>\d+)")
    def remove_member(self, request, pk=None, user_id=None):
        project = self.get_object()
        self._owner_only(project)
        deleted, _ = ProjectMember.objects.filter(project=project, user_id=user_id).delete()
        return Response(status=204 if deleted else 404)


class _EditableChildMixin:
    """Stages and tasks: anyone with access can read; only owner/editor members can change."""

    def _check_edit(self, project):
        if not services.can_edit(self.request.user, project):
            raise PermissionDenied("You have read-only access to this project.")


@extend_schema(tags=["Projects"])
class StageViewSet(_EditableChildMixin, mixins.RetrieveModelMixin, mixins.UpdateModelMixin, viewsets.GenericViewSet):
    serializer_class = StageSerializer
    permission_classes = [IsAuthenticated]
    http_method_names = ["get", "patch", "post", "head", "options"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return ProjectStage.objects.none()
        return ProjectStage.objects.filter(project__in=_projects_for(self.request.user)).select_related("project").prefetch_related("tasks")

    def perform_update(self, serializer):
        self._check_edit(serializer.instance.project)
        new_status = serializer.validated_data.pop("status", None)
        serializer.save()
        if new_status and new_status != serializer.instance.status:
            services.set_stage_status(serializer.instance, new_status)

    @extend_schema(request=TaskSerializer, responses=TaskSerializer)
    @action(detail=True, methods=["post"])
    def tasks(self, request, pk=None):
        stage = self.get_object()
        self._check_edit(stage.project)
        s = TaskSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        task = s.save(stage=stage, order=stage.tasks.count())
        return Response(TaskSerializer(task).data, status=201)


@extend_schema(tags=["Projects"])
class TaskViewSet(_EditableChildMixin, mixins.UpdateModelMixin, mixins.DestroyModelMixin, viewsets.GenericViewSet):
    serializer_class = TaskSerializer
    permission_classes = [IsAuthenticated]
    http_method_names = ["patch", "delete", "head", "options"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return StageTask.objects.none()
        return StageTask.objects.filter(stage__project__in=_projects_for(self.request.user)).select_related("stage__project")

    def perform_update(self, serializer):
        self._check_edit(serializer.instance.stage.project)
        done = serializer.validated_data.get("is_done")
        extra = {}
        if done is not None:
            extra["completed_at"] = timezone.now() if done else None
        serializer.save(**extra)

    def perform_destroy(self, instance):
        self._check_edit(instance.stage.project)
        instance.delete()
