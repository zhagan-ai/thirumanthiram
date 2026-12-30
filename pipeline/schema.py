"""JSON Schema Draft 2020-12 definition for data/thirumanthiram.json."""

from __future__ import annotations

from typing import Any

THIRUMANTHIRAM_SCHEMA: dict[str, Any] = {
    "$schema": "https://json-schema.org/draft/2020-12/schema",
    "$id": "https://projectmadurai.org/schemas/thirumanthiram.schema.json",
    "title": "Thirumanthiram Canonical Dataset",
    "type": "object",
    "additionalProperties": False,
    "required": [
        "schema_version",
        "work",
        "work_translit",
        "author",
        "thirumurai",
        "meter",
        "generated_at",
        "sources",
        "metadata",
        "total_verses",
        "tantrams",
        "unresolved_gaps",
    ],
    "properties": {
        "schema_version": {"type": "string", "pattern": r"^\d+\.\d+\.\d+$"},
        "work": {"type": "string", "minLength": 1},
        "work_translit": {"type": "string", "minLength": 1},
        "author": {"type": "string", "minLength": 1},
        "thirumurai": {"type": "integer", "const": 10},
        "meter": {"type": "string", "minLength": 1},
        "generated_at": {"type": "string", "format": "date-time"},
        "sources": {
            "type": "array",
            "minItems": 1,
            "items": {
                "type": "object",
                "additionalProperties": False,
                "required": ["id", "name", "base_url"],
                "properties": {
                    "id": {"type": "string", "minLength": 1},
                    "name": {"type": "string", "minLength": 1},
                    "base_url": {"type": "string", "pattern": r"^https?://"},
                },
            },
        },
        "metadata": {
            "type": "object",
            "additionalProperties": True,
            "required": ["normalization", "numbering_notes"],
            "properties": {
                "normalization": {"type": "string", "const": "Unicode NFC"},
                "numbering_notes": {"type": "string", "minLength": 1},
            },
        },
        "total_verses": {"type": "integer", "minimum": 0},
        "tantrams": {
            "type": "array",
            "items": {
                "type": "object",
                "additionalProperties": False,
                "required": ["tantram_number", "title", "chapters"],
                "properties": {
                    "tantram_number": {"type": "integer", "minimum": 0, "maximum": 9},
                    "title": {"type": ["string", "null"]},
                    "chapters": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "additionalProperties": False,
                            "required": ["chapter_number", "title", "verses"],
                            "properties": {
                                "chapter_number": {"type": "integer", "minimum": 0},
                                "title": {"type": ["string", "null"]},
                                "verses": {
                                    "type": "array",
                                    "items": {
                                        "type": "object",
                                        "additionalProperties": False,
                                        "required": [
                                            "id",
                                            "verse_number",
                                            "chapter_verse_number",
                                            "thirumurai_ref",
                                            "lines",
                                            "text",
                                            "source",
                                            "source_ref",
                                            "variant_readings",
                                            "missing_fields",
                                        ],
                                        "properties": {
                                            "id": {
                                                "type": "string",
                                                "pattern": r"^tm-\d{4,}$",
                                            },
                                            "verse_number": {
                                                "type": "integer",
                                                "minimum": 1,
                                            },
                                            "chapter_verse_number": {
                                                "type": ["integer", "null"],
                                                "minimum": 1,
                                            },
                                            "thirumurai_ref": {
                                                "type": ["string", "null"],
                                                "pattern": r"^10\.\d{2}\.\d{2,3}$",
                                            },
                                            "lines": {
                                                "type": "array",
                                                "items": {"type": "string"},
                                            },
                                            "text": {"type": ["string", "null"]},
                                            "source": {
                                                "type": "string",
                                                "enum": [
                                                    "project_madurai",
                                                    "shaivam_org",
                                                    "tamil_wikisource",
                                                ],
                                            },
                                            "source_ref": {"type": "string", "minLength": 1},
                                            "variant_readings": {
                                                "type": "array",
                                                "items": {"type": "string"},
                                            },
                                            "missing_fields": {
                                                "type": "array",
                                                "items": {"type": "string"},
                                            },
                                        },
                                    },
                                },
                            },
                        },
                    },
                },
            },
        },
        "unresolved_gaps": {
            "type": "array",
            "items": {
                "type": "object",
                "additionalProperties": False,
                "required": ["after_verse", "before_verse"],
                "properties": {
                    "after_verse": {"type": "integer", "minimum": 0},
                    "before_verse": {"type": "integer", "minimum": 1},
                },
            },
        },
    },
}
