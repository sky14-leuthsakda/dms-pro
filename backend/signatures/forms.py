# pyrefly: ignore [missing-import]
from django import forms
from django.contrib.auth.models import User
from .models import DocumentSignature, SignatureRequest, SavedSignature


class SignDocumentForm(forms.ModelForm):
    signature_data = forms.CharField(widget=forms.HiddenInput())

    class Meta:
        model = DocumentSignature
        fields = ['signer_title', 'signature_type', 'notes']
        widgets = {
            'signer_title': forms.TextInput(attrs={
                'class': 'modern-input w-100',
                'placeholder': 'ເຊັ່ນ: ຜູ້ອຳນວຍການ, ຫົວໜ້າພະແນກການເງິນ, ນັກບັນຊີ...'
            }),
            'signature_type': forms.HiddenInput(),
            'notes': forms.Textarea(attrs={
                'class': 'modern-input w-100',
                'rows': 2,
                'placeholder': 'ໝາຍເຫດ ຫຼື ເຫດຜົນການເຊັນ (ຖ້າມີ)...'
            }),
        }


class SignatureRequestForm(forms.ModelForm):
    class Meta:
        model = SignatureRequest
        fields = ['assigned_to', 'message']
        widgets = {
            'assigned_to': forms.Select(attrs={
                'class': 'form-select modern-input w-100',
                'required': 'required'
            }),
            'message': forms.Textarea(attrs={
                'class': 'modern-input w-100',
                'rows': 3,
                'placeholder': 'ຂໍ້ຄວາມແຈ້ງເຕືອນຫາຜູ້ເຊັນ (ເຊັ່ນ: ກະລຸນາກວດສອບ ແລະ ເຊັນເອກະສານນີ້ດ່ວນ)...'
            }),
        }

    def __init__(self, *args, **kwargs):
        current_user = kwargs.pop('current_user', None)
        super().__init__(*args, **kwargs)
        if current_user:
            self.fields['assigned_to'].queryset = User.objects.exclude(id=current_user.id).order_by('username')
