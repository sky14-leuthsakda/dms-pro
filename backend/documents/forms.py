from django import forms
from .models import Document

class DocumentForm(forms.ModelForm):
    class Meta:
        model = Document
        fields = ['title', 'description', 'category', 'file']
        widgets = {
            'title': forms.TextInput(attrs={
                'class': 'form-control-dark',
                'style': 'width:100%',
                'placeholder': 'ໃສ່ຊື່ເອກະສານ...'
            }),
            'description': forms.Textarea(attrs={
                'class': 'form-control-dark',
                'style': 'width:100%;height:120px;resize:vertical',
                'placeholder': 'ໃສ່ຄຳອະທິບາຍ...'
            }),
            'category': forms.Select(attrs={
                'class': 'form-select-dark',
                'style': 'width:100%'
            }),
        }