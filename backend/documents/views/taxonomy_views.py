from django.shortcuts import render, redirect, get_object_or_404
from django.contrib.auth.decorators import login_required
from django.contrib import messages

from ..models import Category, Tag
from ..forms import CategoryForm, TagForm
from .. import selectors
from ..services import taxonomy_service


@login_required(login_url='/login/')
def category_list(request):
    """ລາຍການ Categories ພ້ອມຟອມສ້າງໃໝ່"""
    categories = selectors.get_categories_with_counts()

    if request.method == 'POST':
        form = CategoryForm(request.POST)
        if form.is_valid():
            cat = taxonomy_service.save_category_from_form(form)
            messages.success(request, f'ເພີ່ມໝວດໝູ່ "{cat.name}" ສຳເລັດແລ້ວ')
            return redirect('category_list')
    else:
        form = CategoryForm()

    return render(request, 'documents/categories.html', {
        'categories': categories,
        'form': form
    })


@login_required(login_url='/login/')
def category_edit(request, pk):
    """ແກ້ໄຂໝວດໝູ່"""
    category = get_object_or_404(Category, pk=pk)
    if request.method == 'POST':
        form = CategoryForm(request.POST, instance=category)
        if form.is_valid():
            taxonomy_service.save_category_from_form(form)
            messages.success(request, f'ແກ້ໄຂໝວດໝູ່ "{category.name}" ສຳເລັດແລ້ວ')
            return redirect('category_list')
    else:
        form = CategoryForm(instance=category)

    return render(request, 'documents/category_edit.html', {
        'form': form,
        'category': category
    })


@login_required(login_url='/login/')
def category_delete(request, pk):
    """ລົບໝວດໝູ່"""
    category = get_object_or_404(Category, pk=pk)
    if request.method == 'POST':
        name = taxonomy_service.delete_category_object(category)
        messages.success(request, f'ລົບໝວດໝູ່ "{name}" ສຳເລັດແລ້ວ')
        return redirect('category_list')
    return render(request, 'documents/category_confirm_delete.html', {'category': category})


@login_required(login_url='/login/')
def tag_list(request):
    """ລາຍການ Tags ພ້ອມຟອມສ້າງໃໝ່"""
    tags = selectors.get_tags_with_counts()

    if request.method == 'POST':
        form = TagForm(request.POST)
        if form.is_valid():
            tag = taxonomy_service.save_tag_from_form(form)
            messages.success(request, f'ເພີ່ມ Tag "{tag.name}" ສຳເລັດແລ້ວ')
            return redirect('tag_list')
    else:
        form = TagForm()

    return render(request, 'documents/tags.html', {
        'tags': tags,
        'form': form
    })


@login_required(login_url='/login/')
def tag_delete(request, pk):
    """ລົບ Tag"""
    tag = get_object_or_404(Tag, pk=pk)
    if request.method == 'POST':
        name = taxonomy_service.delete_tag_object(tag)
        messages.success(request, f'ລົບ Tag "#{name}" ສຳເລັດແລ້ວ')
        return redirect('tag_list')
    return render(request, 'documents/tag_confirm_delete.html', {'tag': tag})
