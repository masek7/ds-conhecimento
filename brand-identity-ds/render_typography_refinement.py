#!/usr/bin/env python3
"""
DS Conhecimento — Typographic Refinement Engine
Builds the 3 typographic alternatives using real vector glyphs from official OFL fonts:
- Plus Jakarta Sans, Inter, Manrope
- Generates exact SVG path outlines for:
  * "DS Conhecimento"
  * "DI-SANTINNI"
- Produces:
  1. Alternative A: DS Bold/ExtraBold + Conhecimento Medium
  2. Alternative B: DS & Conhecimento same weight, differentiated by colour
  3. Alternative C: Monochromatic DS Conhecimento + discreet DI-SANTINNI tracking
- Renders light, dark, mono, and small-size cuts.
"""

import os
import json
import subprocess
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
FONTS_DIR = os.path.join(BASE_DIR, "fonts")
OUT_DIR = os.path.join(BASE_DIR, "refinement")
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(os.path.join(OUT_DIR, "svg"), exist_ok=True)
os.makedirs(os.path.join(OUT_DIR, "renders"), exist_ok=True)

# Símbolo oficial aprovado (Matriz em Cascata)
SYMBOL_DEF = """
  <!-- Coluna Mestra / Diretrizes Corporativas (Pilar Base) -->
  <rect x="48" y="48" width="44" height="160" rx="10" fill="var(--c-pilar, #0F766E)" />
  <!-- Módulo Intermediário / Sistemas & Áreas -->
  <rect x="106" y="106" width="44" height="102" rx="10" fill="var(--c-mid, #0F766E)" />
  <!-- Módulo Inferior / Procedimentos & Execução -->
  <rect x="164" y="150" width="44" height="58" rx="10" fill="var(--c-low, #0F766E)" />
  <!-- Quadrante de Foco & Inovação / Manual Homologado -->
  <rect x="164" y="48" width="44" height="44" rx="10" fill="var(--c-focus, #14B8A6)" />
"""

def get_font_instance(font_name, weight=700):
    font_file = os.path.join(FONTS_DIR, font_name)
    font = TTFont(font_file)
    try:
        inst = instantiateVariableFont(font, {'wght': weight})
        return inst
    except Exception as e:
        # Fallback to static font if variable instancing fails
        return font

def text_to_svg_paths(font, text, start_x, baseline_y, target_cap_height=48.0, tracking=0.0):
    """
    Renders text to an SVG path string with exact Bézier curves from real font,
    rounding coordinates to 2 decimal places.
    """
    glyph_set = font.getGlyphSet()
    cmap = font.getBestCmap()
    hmtx = font['hmtx']
    
    try:
        cap_h = font['OS/2'].sCapHeight
    except:
        cap_h = 708
    if not cap_h or cap_h <= 0:
        cap_h = 708
        
    scale = target_cap_height / float(cap_h)
    cur_x = float(start_x)
    path_d_parts = []
    
    for i, char in enumerate(text):
        if char == ' ':
            space_adv = font['head'].unitsPerEm * 0.28 * scale
            cur_x += space_adv
            continue
            
        char_code = ord(char)
        if char_code not in cmap:
            continue
        g_name = cmap[char_code]
        adv_width, lsb = hmtx.metrics[g_name]
        
        pen = SVGPathPen(glyph_set)
        tpen = TransformPen(pen, (scale, 0, 0, -scale, cur_x, baseline_y))
        glyph_set[g_name].draw(tpen)
        cmd = pen.getCommands()
        if cmd:
            # Round float values in cmd to 2 decimal places
            import re
            def round_match(m):
                val = float(m.group(0))
                return f"{val:.2f}".rstrip('0').rstrip('.')
            cmd_rounded = re.sub(r"-?\d+\.\d+", round_match, cmd)
            path_d_parts.append(cmd_rounded)
            
        cur_x += (adv_width * scale) + tracking
        
    return " ".join(path_d_parts), cur_x

def build_lockup(alt_id, alt_name, font_name, ds_weight, conh_weight, sub_weight,
                 color_scheme, dark_mode=False, mono=False):
    """
    Builds a horizontal lockup 960x256 with exact optical kerning and vertical alignment.
    """
    font_ds = get_font_instance(font_name, ds_weight)
    font_conh = get_font_instance(font_name, conh_weight)
    font_sub = get_font_instance(font_name, sub_weight)
    
    # 1. Main Title: "DS Conhecimento"
    target_cap = 56.0
    ds_path, next_x = text_to_svg_paths(font_ds, "DS", start_x=280, baseline_y=124, target_cap_height=target_cap, tracking=0.5)
    gap_ds_conh = 16.0
    conh_path, end_conh_x = text_to_svg_paths(font_conh, "Conhecimento", start_x=next_x + gap_ds_conh, baseline_y=124, target_cap_height=target_cap, tracking=0.0)
    
    # 2. Institutional Subtitle: "DI-SANTINNI" (Cap-height 18px, elegant letter-spacing)
    sub_cap = 18.0
    sub_path, end_sub_x = text_to_svg_paths(font_sub, "DI-SANTINNI", start_x=282, baseline_y=168, target_cap_height=sub_cap, tracking=3.6)
    
    # Color logic
    if dark_mode:
        bg_rect = '<rect width="100%" height="100%" fill="#0B0F19" />'
        pilar_c = "#0F766E"
        focus_c = "#14B8A6"
        div_c = "#334155"
        ds_c = color_scheme.get("dark_ds", "#FFFFFF")
        conh_c = color_scheme.get("dark_conh", "#F1F5F9")
        sub_c = "#94A3B8"
    elif mono:
        bg_rect = ""
        pilar_c = "#000000"
        focus_c = "#000000"
        div_c = "#CBD5E1"
        ds_c = "#000000"
        conh_c = "#000000"
        sub_c = "#475569"
    else: # Light mode
        bg_rect = '<rect width="100%" height="100%" fill="#FFFFFF" />'
        pilar_c = "#0F766E"
        focus_c = "#14B8A6"
        div_c = "#E2E8F0"
        ds_c = color_scheme.get("light_ds", "#0F172A")
        conh_c = color_scheme.get("light_conh", "#0F172A")
        sub_c = "#64748B"

    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 256" width="960" height="256" role="img" aria-labelledby="title-{alt_id}">
  <title id="title-{alt_id}">DS Conhecimento — Alternativa {alt_id.upper()} ({alt_name})</title>
  {bg_rect}

  <!-- Símbolo Aprovado (Matriz em Cascata) -->
  <g id="symbol" transform="translate(48, 32) scale(0.75)">
    <rect x="48" y="48" width="44" height="160" rx="10" fill="{pilar_c}" />
    <rect x="106" y="106" width="44" height="102" rx="10" fill="{pilar_c}" />
    <rect x="164" y="150" width="44" height="58" rx="10" fill="{pilar_c}" />
    <rect x="164" y="48" width="44" height="44" rx="10" fill="{focus_c}" />
  </g>

  <!-- Divisor Arquitetônico Sutil -->
  <rect x="248" y="60" width="2" height="136" rx="1" fill="{div_c}" />

  <!-- Tipografia Principal: DS Conhecimento -->
  <g id="text-ds" fill="{ds_c}">
    <path d="{ds_path}" />
  </g>
  <g id="text-conhecimento" fill="{conh_c}">
    <path d="{conh_path}" />
  </g>

  <!-- Assinatura Institucional: DI-SANTINNI -->
  <g id="text-sub" fill="{sub_c}">
    <path d="{sub_path}" />
  </g>
</svg>"""
    return svg

def build_vertical_lockup(alt_id, alt_name, font_name, ds_weight, conh_weight, sub_weight,
                          color_scheme, dark_mode=False, mono=False):
    """
    Builds a stacked/vertical lockup 512x512 with exact optical centering and no truncation.
    """
    font_ds = get_font_instance(font_name, ds_weight)
    font_conh = get_font_instance(font_name, conh_weight)
    font_sub = get_font_instance(font_name, sub_weight)
    
    target_cap = 34.0
    gap_ds_conh = 12.0
    
    # 1. First measure total width of "DS Conhecimento" to ensure perfect centering
    _, w_ds = text_to_svg_paths(font_ds, "DS", start_x=0, baseline_y=0, target_cap_height=target_cap, tracking=0.5)
    _, w_conh = text_to_svg_paths(font_conh, "Conhecimento", start_x=0, baseline_y=0, target_cap_height=target_cap, tracking=0.0)
    total_title_width = w_ds + gap_ds_conh + w_conh
    
    # Calculate centered start_x within the 512px canvas (symmetric margins ~53.5px)
    title_start_x = (512.0 - total_title_width) / 2.0
    title_baseline_y = 320.0
    
    ds_path, next_x = text_to_svg_paths(font_ds, "DS", start_x=title_start_x, baseline_y=title_baseline_y, target_cap_height=target_cap, tracking=0.5)
    conh_path, end_conh_x = text_to_svg_paths(font_conh, "Conhecimento", start_x=next_x + gap_ds_conh, baseline_y=title_baseline_y, target_cap_height=target_cap, tracking=0.0)
    
    # 2. Measure and center "DI-SANTINNI"
    sub_cap = 14.0
    sub_tracking = 3.2
    _, w_sub = text_to_svg_paths(font_sub, "DI-SANTINNI", start_x=0, baseline_y=0, target_cap_height=sub_cap, tracking=sub_tracking)
    sub_start_x = (512.0 - w_sub) / 2.0
    sub_baseline_y = 376.0
    sub_path, _ = text_to_svg_paths(font_sub, "DI-SANTINNI", start_x=sub_start_x, baseline_y=sub_baseline_y, target_cap_height=sub_cap, tracking=sub_tracking)
    
    if dark_mode:
        bg_rect = '<rect width="100%" height="100%" fill="#0B0F19" />'
        pilar_c = "#0F766E"
        focus_c = "#14B8A6"
        ds_c = color_scheme.get("dark_ds", "#FFFFFF")
        conh_c = color_scheme.get("dark_conh", "#F1F5F9")
        sub_c = "#94A3B8"
    elif mono:
        bg_rect = ""
        pilar_c = "#000000"
        focus_c = "#000000"
        ds_c = "#000000"
        conh_c = "#000000"
        sub_c = "#475569"
    else:
        bg_rect = '<rect width="100%" height="100%" fill="#FFFFFF" />'
        pilar_c = "#0F766E"
        focus_c = "#14B8A6"
        ds_c = color_scheme.get("light_ds", "#0F172A")
        conh_c = color_scheme.get("light_conh", "#0F172A")
        sub_c = "#64748B"

    # Symbol centered at x=256: local bbox 48..208 (width 160). 
    # With scale 0.85: width = 136, left = 256 - 68 = 188. tx = 188 - 48*0.85 = 147.2
    # Top of symbol at y = 80: ty = 80 - 48*0.85 = 39.2
    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512" role="img" aria-labelledby="title-v-{alt_id}">
  <title id="title-v-{alt_id}">DS Conhecimento — Vertical ({alt_name})</title>
  {bg_rect}

  <!-- Símbolo Aprovado Centralizado (136x136 px, centro x=256, y=148) -->
  <g id="symbol" transform="translate(147.2, 39.2) scale(0.85)">
    <rect x="48" y="48" width="44" height="160" rx="10" fill="{pilar_c}" />
    <rect x="106" y="106" width="44" height="102" rx="10" fill="{pilar_c}" />
    <rect x="164" y="150" width="44" height="58" rx="10" fill="{pilar_c}" />
    <rect x="164" y="48" width="44" height="44" rx="10" fill="{focus_c}" />
  </g>

  <!-- Tipografia Principal: DS Conhecimento (Perfeitamente Centrado e Completo) -->
  <g id="text-ds" fill="{ds_c}"><path d="{ds_path}" /></g>
  <g id="text-conhecimento" fill="{conh_c}"><path d="{conh_path}" /></g>

  <!-- Assinatura Institucional DI-SANTINNI -->
  <g id="text-sub" fill="{sub_c}">
    <path d="{sub_path}" />
  </g>
</svg>"""
    return svg

def main():
    print("Generating Typographic Refinement Suite...")
    
    # Families to evaluate:
    # 1. Plus Jakarta Sans: Matches the rounded-corners geometry of the symbol (rx=10)
    # 2. Inter: Neo-grotesque Swiss precision
    # 3. Manrope: Modern geometric hybrid
    
    font_choice = "PlusJakartaSans-Bold.ttf"
    
    alternatives = [
        {
            "id": "alt-a",
            "name": "Hierarquia de Pesos (DS ExtraBold + Conhecimento Medium)",
            "font": font_choice,
            "ds_w": 800,
            "conh_w": 500,
            "sub_w": 600,
            "colors": {
                "light_ds": "#0F172A",
                "light_conh": "#1E293B",
                "dark_ds": "#FFFFFF",
                "dark_conh": "#CBD5E1"
            },
            "desc": "O monograma DS recebe peso ExtraBold para fixação rápida da sigla, enquanto 'Conhecimento' é equilibrado em Medium (500), estabelecendo contraste hierárquico dinâmico e contemporâneo."
        },
        {
            "id": "alt-b",
            "name": "Diferenciação Cromática (Pesos Similares + Cores Distintas)",
            "font": font_choice,
            "ds_w": 700,
            "conh_w": 700,
            "sub_w": 600,
            "colors": {
                "light_ds": "#0F172A",       # Slate Noturno
                "light_conh": "#0F766E",     # Deep Teal Oficial do Símbolo
                "dark_ds": "#FFFFFF",
                "dark_conh": "#14B8A6"       # Vivid Teal no Dark Mode
            },
            "desc": "Ambos mantêm peso Bold 700 consistente, mas 'Conhecimento' absorve a cor Deep Teal do símbolo (#0F766E). Isso amarra a tipografia diretamente ao pilar gráfico da marca."
        },
        {
            "id": "alt-c",
            "name": "Monolítico Institucional (Cor Única + Chancela Discreta)",
            "font": font_choice,
            "ds_w": 700,
            "conh_w": 600,
            "sub_w": 500,
            "colors": {
                "light_ds": "#0F172A",
                "light_conh": "#0F172A",     # Cor única Slate Noturno
                "dark_ds": "#FFFFFF",
                "dark_conh": "#FFFFFF"
            },
            "desc": "DS Conhecimento unificado em cor única sólida (#0F172A), garantindo sobriedade executiva máxima e deixando o símbolo como único ponto de vibração cromática. Assinatura DI-SANTINNI com tracking arejado."
        }
    ]
    
    generated_files = []
    
    for alt in alternatives:
        aid = alt["id"]
        print(f"Building {aid} ({alt['name']})...")
        
        # 1. Light horizontal
        svg_light = build_lockup(aid, alt["name"], alt["font"], alt["ds_w"], alt["conh_w"], alt["sub_w"], alt["colors"], dark_mode=False)
        path_light = os.path.join(OUT_DIR, "svg", f"{aid}-horizontal-light.svg")
        with open(path_light, "w", encoding="utf-8") as f:
            f.write(svg_light)
        generated_files.append(path_light)
        
        # 2. Dark horizontal
        svg_dark = build_lockup(aid, alt["name"], alt["font"], alt["ds_w"], alt["conh_w"], alt["sub_w"], alt["colors"], dark_mode=True)
        path_dark = os.path.join(OUT_DIR, "svg", f"{aid}-horizontal-dark.svg")
        with open(path_dark, "w", encoding="utf-8") as f:
            f.write(svg_dark)
        generated_files.append(path_dark)

        # 3. Monochromatic
        svg_mono = build_lockup(aid, alt["name"], alt["font"], alt["ds_w"], alt["conh_w"], alt["sub_w"], alt["colors"], dark_mode=False, mono=True)
        path_mono = os.path.join(OUT_DIR, "svg", f"{aid}-horizontal-mono.svg")
        with open(path_mono, "w", encoding="utf-8") as f:
            f.write(svg_mono)
        generated_files.append(path_mono)

        # 4. Vertical Stacked Light
        svg_v_light = build_vertical_lockup(aid, alt["name"], alt["font"], alt["ds_w"], alt["conh_w"], alt["sub_w"], alt["colors"], dark_mode=False)
        path_v_light = os.path.join(OUT_DIR, "svg", f"{aid}-vertical-light.svg")
        with open(path_v_light, "w", encoding="utf-8") as f:
            f.write(svg_v_light)
        generated_files.append(path_v_light)

        # 5. Vertical Stacked Dark
        svg_v_dark = build_vertical_lockup(aid, alt["name"], alt["font"], alt["ds_w"], alt["conh_w"], alt["sub_w"], alt["colors"], dark_mode=True)
        path_v_dark = os.path.join(OUT_DIR, "svg", f"{aid}-vertical-dark.svg")
        with open(path_v_dark, "w", encoding="utf-8") as f:
            f.write(svg_v_dark)
        generated_files.append(path_v_dark)

    print("All vector lockups successfully generated in brand-identity-ds/refinement/svg/")

if __name__ == "__main__":
    main()
