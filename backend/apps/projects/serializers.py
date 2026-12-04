from django.contrib.auth import get_user_model
from rest_framework import serializers

from apps.properties.models import Property

from . import services
from .models import ConstructionProject, ProjectMember, ProjectStage, StageTask, StageTemplate

User = get_user_model()


class StageTemplateSerializer(serializers.ModelSerializer):
    class Meta:
        model = StageTemplate
        fields = ["id", "order", "name", "description", "default_checklist", "estimated_days", "is_active"]

    def validate_default_checklist(self, v):
        if not isinstance(v, list) or not all(isinstance(x, str) and x.strip() for x in v):
            raise serializers.ValidationError("Provide a list of task titles.")
        return v


class TaskSerializer(serializers.ModelSerializer):
    class Meta:
        model = StageTask
        fields = ["id", "stage", "title", "is_done", "completed_at", "order"]
        read_only_fields = ["stage", "completed_at"]


class StageSerializer(serializers.ModelSerializer):
    tasks = TaskSerializer(many=True, read_only=True)

    class Meta:
        model = ProjectStage
        fields = ["id", "project", "order", "name", "description", "estimated_days", "status", "start_date",
                  "expected_end_date", "completed_at", "tasks"]
        read_only_fields = ["project", "order", "name", "completed_at"]

    def validate(self, attrs):
        s = attrs.get("start_date", self.instance.start_date if self.instance else None)
        e = attrs.get("expected_end_date", self.instance.expected_end_date if self.instance else None)
        if s and e and e < s:
            raise serializers.ValidationError("expected_end_date cannot be before start_date.")
        return attrs


class MemberSerializer(serializers.ModelSerializer):
    email = serializers.EmailField(source="user.email", read_only=True)

    class Meta:
        model = ProjectMember
        fields = ["id", "user", "email", "role"]


class AddMemberSerializer(serializers.Serializer):
    email = serializers.EmailField()
    role = serializers.ChoiceField(choices=ProjectMember.Role.choices, default="viewer")


class ProjectSerializer(serializers.ModelSerializer):
    progress = serializers.SerializerMethodField()
    my_access = serializers.SerializerMethodField()

    class Meta:
        model = ConstructionProject
        fields = ["id", "title", "description", "property", "district", "start_date", "expected_completion",
                  "status", "owner", "my_access", "progress", "created_at"]
        read_only_fields = ["owner", "status", "created_at"]

    def get_progress(self, obj) -> dict:
        return services.progress(obj)

    def get_my_access(self, obj) -> str:
        return services.access_level(self.context["request"].user, obj)

    def validate_property(self, prop):
        u = self.context["request"].user
        if prop and prop.seller_id != u.id and not u.is_platform_admin:
            raise serializers.ValidationError("You can only link your own property.")
        return prop

    def validate(self, attrs):
        s = attrs.get("start_date", self.instance.start_date if self.instance else None)
        e = attrs.get("expected_completion", self.instance.expected_completion if self.instance else None)
        if s and e and e < s:
            raise serializers.ValidationError("expected_completion cannot be before start_date.")
        return attrs


class ProjectDetailSerializer(ProjectSerializer):
    stages = StageSerializer(many=True, read_only=True)
    members = MemberSerializer(many=True, read_only=True)

    class Meta(ProjectSerializer.Meta):
        fields = ProjectSerializer.Meta.fields + ["stages", "members"]
