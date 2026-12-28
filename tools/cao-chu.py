#!/usr/bin/env python3
"""Làm chữ cao hơn mà giữ nguyên bề ngang: nhân tọa độ dọc của phông gốc với một hệ số.

Dùng: python3 tools/cao-chu.py <thư mục phông gốc .woff2> [hệ số, mặc định 1.15]
Cần: pip install fonttools brotli
Phông gốc: Source Serif 4 và Be Vietnam Pro từ Fontsource. Bản sửa mang tên khác theo giấy phép OFL.
"""
import pathlib
import sys

from fontTools.ttLib import TTFont

SOURCE = pathlib.Path(sys.argv[1])
FACTOR = float(sys.argv[2]) if len(sys.argv) > 2 else 1.15
OUT = pathlib.Path(__file__).resolve().parent.parent / "fonts"
NAMES = {"source-serif-4": ("chu-cao-serif", "Chu Cao Serif"), "be-vietnam-pro": ("chu-cao-sans", "Chu Cao Sans")}

scale = lambda n: round(n * FACTOR)


def scale_glyphs(font):
    for name in font.getGlyphOrder():
        glyph = font["glyf"][name]
        if glyph.isComposite():
            for part in glyph.components:
                if hasattr(part, "y"):
                    part.y = scale(part.y)
        elif glyph.numberOfContours > 0:
            glyph.coordinates.scale((1, FACTOR))
            glyph.coordinates.toInt()
        glyph.removeHinting()
    for name in font.getGlyphOrder():
        font["glyf"][name].recalcBounds(font["glyf"])
    if "gvar" in font:
        for variations in font["gvar"].variations.values():
            for v in variations:
                v.coordinates = [c and (c[0], scale(c[1])) for c in v.coordinates]


def scale_positions(node, seen):
    """GPOS: chỉ các giá trị theo chiều dọc."""
    if id(node) in seen or not hasattr(node, "__dict__"):
        return
    seen.add(id(node))
    for key, value in list(vars(node).items()):
        if key in ("YCoordinate", "YPlacement", "YAdvance") and isinstance(value, int):
            setattr(node, key, scale(value))
        for child in value if isinstance(value, list) else [value]:
            if key != "reader" and key != "font":
                scale_positions(child, seen)


for path in sorted(SOURCE.glob("*.woff2")):
    prefix = next(p for p in NAMES if path.name.startswith(p))
    slug, family = NAMES[prefix]
    font = TTFont(path)
    scale_glyphs(font)
    font["GPOS"].ensureDecompiled(recurse=True)
    scale_positions(font["GPOS"].table, set())
    for table, fields in {
        "hhea": ("ascent", "descent", "lineGap"),
        "OS/2": ("sTypoAscender", "sTypoDescender", "sTypoLineGap", "usWinAscent", "usWinDescent", "sxHeight", "sCapHeight", "yStrikeoutPosition"),
        "post": ("underlinePosition",),
    }.items():
        for field in fields:
            if hasattr(font[table], field):
                setattr(font[table], field, scale(getattr(font[table], field)))
    for table in ("fpgm", "prep", "cvt ", "BASE"):
        if table in font:
            del font[table]
    for record in font["name"].names:
        text = record.toUnicode()
        if record.nameID != 0:
            for old in ("Source Serif 4", "SourceSerif4", "Be Vietnam Pro", "BeVietnamPro"):
                text = text.replace(old, family if " " in old else family.replace(" ", ""))
            record.string = text
    font.flavor = "woff2"
    target = OUT / path.name.replace(prefix, slug)
    font.save(target)
    print(target.name, target.stat().st_size)
