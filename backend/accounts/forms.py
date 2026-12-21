from django import forms

from documents.validators import validate_image_file
from .models import UserProfile


class ProfileImageForm(forms.ModelForm):
    """Validate uploaded user profile avatar images and size limits."""

    avatar = forms.ImageField(
        label='ຮູບປະຈຳຕົວ',
        error_messages={'invalid_image': 'ຮູບພາບບໍ່ຖືກຕ້ອງ'},
        widget=forms.FileInput(attrs={
            'class': 'form-control',
            'accept': 'image/*',
        }),
    )

    class Meta:
        model = UserProfile
        fields = ('avatar',)

    def clean_avatar(self):
        avatar = self.cleaned_data['avatar']
        validate_image_file(avatar, max_size=5 * 1024 * 1024)
        return avatar
