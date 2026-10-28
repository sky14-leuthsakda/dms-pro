from ..models import Category, Tag


def save_category_from_form(form):
    """ບັນທຶກ Category ຈາກ Form"""
    return form.save()


def delete_category_object(category):
    """ລົບ Category"""
    name = category.name
    category.delete()
    return name


def save_tag_from_form(form):
    """ບັນທຶກ Tag ຈາກ Form"""
    return form.save()


def delete_tag_object(tag):
    """ລົບ Tag"""
    name = tag.name
    tag.delete()
    return name
