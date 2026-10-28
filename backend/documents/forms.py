from django import forms
from .models import Document, Category, Tag, DocumentComment, DocumentShare


class DocumentForm(forms.ModelForm):
    class Meta:
        model = Document
        fields = ['title', 'description', 'category', 'status', 'confidentiality', 'tags', 'file']
        widgets = {
            'title': forms.TextInput(attrs={
                'class': 'form-control modern-input',
                'placeholder': 'ປ້ອນຊື່ເອກະສານ...',
                'required': 'required'
            }),
            'description': forms.Textarea(attrs={
                'class': 'form-control modern-input',
                'rows': 3,
                'placeholder': 'ປ້ອນຄຳອະທິບາຍ ຫຼື ໝາຍເຫດ...'
            }),
            'category': forms.Select(attrs={
                'class': 'form-select modern-input'
            }),
            'status': forms.Select(attrs={
                'class': 'form-select modern-input'
            }),
            'confidentiality': forms.Select(attrs={
                'class': 'form-select modern-input'
            }),
            'tags': forms.SelectMultiple(attrs={
                'class': 'form-select modern-input tag-select',
                'size': 4
            }),
        }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        if self.instance and self.instance.pk:
            self.fields['file'].required = False


class CategoryForm(forms.ModelForm):
    class Meta:
        model = Category
        fields = ['name', 'description', 'icon', 'color']
        widgets = {
            'name': forms.TextInput(attrs={
                'class': 'form-control modern-input',
                'placeholder': 'ຊື່ໝວດໝູ່ (ເຊັ່ນ: ການເງິນ, ສັນຍາ, ບຸກຄະລາກອນ)...',
                'required': 'required'
            }),
            'description': forms.Textarea(attrs={
                'class': 'form-control modern-input',
                'rows': 2,
                'placeholder': 'ຄຳອະທິບາຍໝວດໝູ່...'
            }),
            'icon': forms.TextInput(attrs={
                'class': 'form-control modern-input',
                'placeholder': 'bi-folder2, bi-cash-stack, bi-file-earmark-text...'
            }),
            'color': forms.TextInput(attrs={
                'type': 'color',
                'class': 'form-control form-control-color modern-color-input',
                'style': 'height: 42px; width: 100%; cursor: pointer;'
            }),
        }


class TagForm(forms.ModelForm):
    class Meta:
        model = Tag
        fields = ['name', 'color']
        widgets = {
            'name': forms.TextInput(attrs={
                'class': 'form-control modern-input',
                'placeholder': 'ຊື່ Tag (ເຊັ່ນ: ດ່ວນ, 2026, CEO)...',
                'required': 'required'
            }),
            'color': forms.TextInput(attrs={
                'type': 'color',
                'class': 'form-control form-control-color modern-color-input',
                'style': 'height: 42px; width: 100%; cursor: pointer;'
            }),
        }


class DocumentCommentForm(forms.ModelForm):
    class Meta:
        model = DocumentComment
        fields = ['comment']
        widgets = {
            'comment': forms.Textarea(attrs={
                'class': 'form-control modern-input',
                'rows': 2,
                'placeholder': 'ຂຽນຄຳເຫັນ ຫຼື ຂໍ້ຄວາມບັນທຶກ...',
                'required': 'required'
            }),
        }


class DocumentShareForm(forms.ModelForm):
    expires_in_days = forms.IntegerField(
        required=False,
        initial=7,
        min_value=1,
        max_value=365,
        widget=forms.NumberInput(attrs={
            'class': 'form-control modern-input',
            'placeholder': 'ຈຳນວນມື້ທີ່ໃຊ້ໄດ້ (ເຊັ່ນ: 7)'
        }),
        help_text='ກຳນົດອາຍຸລິ້ງ (ມື້) — ປະວ່າງໄວ້ຖ້າບໍ່ມີວັນໝົດອາຍຸ'
    )

    class Meta:
        model = DocumentShare
        fields = ['allow_download']
        widgets = {
            'allow_download': forms.CheckboxInput(attrs={
                'class': 'form-check-input'
            }),
        }