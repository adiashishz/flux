from django.urls import path
from .workspaces import WorkspaceListView, WorkspaceDetailView, WorkspaceBoardCreateView
from .boards import BoardListView, BoardDetailView, BoardNestedDetailView, BoardMoveView, PinnedBoardListView
from .columns import BoardColumnCreateView, ColumnDetailView, ColumnMoveView
from .home import HomeView
from .dashboard import DashboardView
from .tags import TagDetailView, TagListView
from .cards import (
    CardBacklinksView,
    CardDetailView,
    CardLookupView,
    CardMoveView,
    ColumnCardCreateView,
    NoteListView,
    PinnedCardListView,
    SearchView,
)

urlpatterns = [
    path("home/", HomeView.as_view(), name="home"),
    path("dashboard/", DashboardView.as_view(), name="dashboard"),
    path("workspaces/", WorkspaceListView.as_view(), name="workspace-list"),
    path("workspaces/<uuid:pk>/", WorkspaceDetailView.as_view(), name="workspace-detail"),
    path("workspaces/<uuid:pk>/boards/", WorkspaceBoardCreateView.as_view(), name="workspace-board-create"),
    path("boards/", BoardListView.as_view(), name="board-list"),
    path("boards/pinned/", PinnedBoardListView.as_view(), name="board-pinned-list"),
    path("boards/<uuid:pk>/", BoardDetailView.as_view(), name="board-detail"),
    path("boards/<uuid:pk>/detail/", BoardNestedDetailView.as_view(), name="board-nested-detail"),
    path("boards/<uuid:pk>/move/", BoardMoveView.as_view(), name="board-move"),
    path("boards/<uuid:pk>/columns/", BoardColumnCreateView.as_view(), name="board-column-create"),
    path("columns/<uuid:pk>/", ColumnDetailView.as_view(), name="column-detail"),
    path("columns/<uuid:pk>/move/", ColumnMoveView.as_view(), name="column-move"),
    path("columns/<uuid:pk>/cards/", ColumnCardCreateView.as_view(), name="column-card-create"),
    path("cards/pinned/", PinnedCardListView.as_view(), name="card-pinned-list"),
    path("cards/lookup/", CardLookupView.as_view(), name="card-lookup"),
    path("cards/<uuid:pk>/backlinks/", CardBacklinksView.as_view(), name="card-backlinks"),
    path("cards/<uuid:pk>/", CardDetailView.as_view(), name="card-detail"),
    path("cards/<uuid:pk>/move/", CardMoveView.as_view(), name="card-move"),
    path("notes/", NoteListView.as_view(), name="note-list"),
    path("search/", SearchView.as_view(), name="search"),
    path("tags/", TagListView.as_view(), name="tag-list"),
    path("tags/<uuid:pk>/", TagDetailView.as_view(), name="tag-detail"),
]
