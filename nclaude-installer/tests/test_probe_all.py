#!/usr/bin/env python3
"""Tests for probe_all.py unified probe script."""
import argparse
import sys
from scripts.probe_all import main, create_parser


def test_probe_all_parser():
    parser = create_parser()
    # Test default args
    args = parser.parse_args([])
    assert args.provider == "all"
    assert args.list_providers is False
    assert args.max_tokens == 512
    assert args.timeout == 90
    assert args.interval == 1.0


def test_probe_all_parser_provider():
    parser = create_parser()
    args = parser.parse_args(["--provider", "gemini"])
    assert args.provider == "gemini"


def test_probe_all_parser_list_providers():
    parser = create_parser()
    args = parser.parse_args(["--list-providers"])
    assert args.list_providers is True


def test_probe_all_main_list_providers(capsys):
    """Test that --list-providers prints available providers."""
    # This test will be more complete once the implementation is done
    parser = create_parser()
    args = parser.parse_args(["--list-providers"])
    # For now just verify the parser works
    assert args.list_providers is True