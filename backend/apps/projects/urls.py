from rest_framework.routers import DefaultRouter

from .views import ProjectViewSet, StageTemplateViewSet, StageViewSet, TaskViewSet

router = DefaultRouter()
router.register("templates", StageTemplateViewSet, basename="stage-template")   # fixed names first
router.register("stages", StageViewSet, basename="project-stage")
router.register("tasks", TaskViewSet, basename="project-task")
router.register("", ProjectViewSet, basename="project")
urlpatterns = router.urls
