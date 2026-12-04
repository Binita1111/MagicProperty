from django.contrib import admin

from .models import ConstructionProject, ProjectMember, ProjectStage, StageTask, StageTemplate


@admin.register(StageTemplate)
class StageTemplateAdmin(admin.ModelAdmin):
    list_display = ["order", "name", "estimated_days", "is_active"]
    list_editable = ["is_active"]


class StageInline(admin.TabularInline):
    model = ProjectStage
    extra = 0
    fields = ["order", "name", "status", "start_date", "expected_end_date"]


class MemberInline(admin.TabularInline):
    model = ProjectMember
    extra = 0


@admin.register(ConstructionProject)
class ProjectAdmin(admin.ModelAdmin):
    list_display = ["title", "owner", "status", "start_date", "expected_completion"]
    list_filter = ["status"]
    search_fields = ["title", "owner__email"]
    inlines = [MemberInline, StageInline]


admin.site.register(StageTask)
