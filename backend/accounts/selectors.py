from django.contrib.auth.models import User
from .models import UserTwoFactor


def get_user_by_id(user_id):
    """ດຶງ User ຕາມ ID"""
    return User.objects.filter(id=user_id).first()


def get_user_by_username(username):
    """ດຶງ User ຕາມ Username"""
    return User.objects.filter(username=username).first()


def get_all_users():
    """ດຶງ Users ທັງໝົດລຽງຕາມວັນທີສ້າງ"""
    return User.objects.all().order_by('-date_joined')


def get_user_two_factor(user):
    """ດຶງ UserTwoFactor record ຂອງ user"""
    return UserTwoFactor.objects.filter(user=user).first()


def check_username_exists(username):
    """ກວດສອບວ່າ Username ນີ້ມີຢູ່ແລ້ວບໍ່"""
    return User.objects.filter(username=username).exists()
