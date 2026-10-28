from django.urls import path
from . import views

urlpatterns = [
    path('', views.signature_dashboard, name='signature_dashboard'),
    path('sign/<int:doc_id>/', views.sign_document, name='sign_document'),
    path('request/<int:doc_id>/', views.request_signature_create, name='request_signature_create'),
    path('decline/<int:request_id>/', views.decline_signature_request, name='decline_signature_request'),
    path('save-profile-signature/', views.save_profile_signature, name='save_profile_signature'),
    path('certificate/<str:certificate_id>/', views.verify_certificate, name='verify_certificate'),
    path('certificate/<str:certificate_id>/download-pdf/', views.download_stamped_pdf, name='download_stamped_pdf'),

]
