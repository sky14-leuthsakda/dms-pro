from django.urls import path
from . import views

urlpatterns = [
    path('', views.document_list, name='document_list'),
    path('upload/', views.document_upload, name='document_upload'),
    path('delete/<int:pk>/', views.document_delete, name='document_delete'),
    path('edit/<int:pk>/', views.document_edit, name='document_edit'),
    path('dashboard/', views.dashboard, name='dashboard'),
    path('audit-log/', views.audit_log_list, name='audit_log_list'),
    path('file/<int:pk>/', views.document_serve, name='document_serve'),
]