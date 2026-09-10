import pytest
from core import security
from datetime import timedelta
from core.exceptions import UnauthorizedException


def test_verify_password_with_correct_password():
    password = "croquetas12"
    hashed_password = security.get_password_hash(password)

    assert  security.verify_password(password, hashed_password)

def test_verify_password_with_wrong_password():
    password = "croquetas12"
    hashed_password = security.get_password_hash(password)
    wrong_password = "croquetas"
    assert not security.verify_password(wrong_password, hashed_password)

def test_get_password_hash_differs_from_plain_password():
    password = "croquetas12"
    hashed_password = security.get_password_hash(password)

    assert password != hashed_password

def test_get_password_hash_produces_different_hashes_for_same_passwords():
    password = "croquetas12"
    hashed_password = security.get_password_hash(password)
    same_password_hashed = security.get_password_hash(password)

    assert same_password_hashed != hashed_password

def test_create_and_decode_access_token():
    payload = {"sub":"dd98be30-0c60-4683-a396-c83134d477e5"}

    token = security.create_access_token(payload, timedelta(minutes=15))

    decoded_token = security.decode_token(token)

    assert payload["sub"] == decoded_token["sub"]
    assert "exp" in decoded_token

def test_decode_token_with_invalid_token():
    invalid_token = "esto.no.es.un.token"

    with pytest.raises(UnauthorizedException):
        security.decode_token(invalid_token)

def test_decode_token_with_expired_token():
    payload = {"sub":"dd98be30-0c60-4683-a396-c83134d477e5"}
    token = security.create_access_token(payload, timedelta(minutes=-1))

    with pytest.raises(UnauthorizedException):
        security.decode_token(token)