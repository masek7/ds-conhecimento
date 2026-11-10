#!/usr/bin/env python3
"""
DS Conhecimento — Official Brand Delivery Kit Builder
Approved Direction:
- Symbol: Concept B "Matriz em Cascata" (The Modular Cascade)
- Typography: Opção A (Hierarquia de Pesos)
  - Family: Plus Jakarta Sans
  - DS: ExtraBold 800 (#0F172A)
  - Conhecimento: Medium 500 (#1E293B)
  - Signature: DI-SANTINNI (SemiBold 600, tracking 3.6)
- Vertical Lockup: Centered without clipping, full word "Conhecimento" guaranteed.
"""

import os
import sys
import json
import subprocess

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DIST_DIR = os.path.join(BASE_DIR, "dist")
SVG_DIR = os.path.join(DIST_DIR, "svg")
PNG_DIR = os.path.join(DIST_DIR, "png")
WEB_DIR = os.path.join(DIST_DIR, "web-icons")
SLIDES_DIR = os.path.join(DIST_DIR, "slides")

for d in [DIST_DIR, SVG_DIR, PNG_DIR, WEB_DIR, SLIDES_DIR]:
    os.makedirs(d, exist_ok=True)

SKILLS_SCRIPTS = r"C:\Users\guilherme.morais\.gemini\skills\logo-design\scripts"

# Import font engine from render_typography_refinement
from render_typography_refinement import get_font_instance, text_to_svg_paths

FONT_NAME = "PlusJakartaSans-Bold.ttf"

# ==============================================================================
# 1. MASTER SYMBOL DEFINITIONS (CONCEPT B: MATRIZ EM CASCATA)
# ==============================================================================

SYMBOL_MASTER_COLOR = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256" role="img" aria-labelledby="title-symbol">
  <title id="title-symbol">DS Conhecimento — Símbolo Oficial (Matriz em Cascata)</title>
  <!-- Coluna Mestra / Diretrizes Corporativas (Pilar Base) -->
  <rect x="48" y="48" width="44" height="160" rx="10" fill="#0F766E" />
  <!-- Módulo Intermediário / Sistemas & Áreas -->
  <rect x="106" y="106" width="44" height="102" rx="10" fill="#0F766E" />
  <!-- Módulo Inferior / Procedimentos & Execução -->
  <rect x="164" y="150" width="44" height="58" rx="10" fill="#0F766E" />
  <!-- Quadrante de Foco & Inovação / Manual Homologado -->
  <rect x="164" y="48" width="44" height="44" rx="10" fill="#14B8A6" />
</svg>"""

SYMBOL_MASTER_MONO = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256" role="img" aria-labelledby="title-symbol-mono">
  <title id="title-symbol-mono">DS Conhecimento — Símbolo Monocromático</title>
  <rect x="48" y="48" width="44" height="160" rx="10" fill="#0F172A" />
  <rect x="106" y="106" width="44" height="102" rx="10" fill="#0F172A" />
  <rect x="164" y="150" width="44" height="58" rx="10" fill="#0F172A" />
  <rect x="164" y="48" width="44" height="44" rx="10" fill="#0F172A" />
</svg>"""

SYMBOL_SMALL_CUT = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256" role="img" aria-labelledby="title-symbol-small">
  <title id="title-symbol-small">DS Conhecimento — Símbolo (Corte Micro 16-24px)</title>
  <rect x="44" y="44" width="46" height="168" rx="6" fill="#0F766E" />
  <rect x="106" y="104" width="46" height="108" rx="6" fill="#0F766E" />
  <rect x="166" y="150" width="46" height="62" rx="6" fill="#0F766E" />
  <rect x="166" y="44" width="46" height="46" rx="6" fill="#14B8A6" />
</svg>"""

# ==============================================================================
# 2. MASTER LOCKUPS (HORIZONTAL & VERTICAL WITH OPÇÃO A TYPOGRAPHY)
# ==============================================================================

def generate_lockups():
    font_ds = get_font_instance(FONT_NAME, 800)
    font_conh = get_font_instance(FONT_NAME, 500)
    font_sub = get_font_instance(FONT_NAME, 600)
    
    # -------------------------------------------------------------
    # Horizontal Lockup (960x256)
    # -------------------------------------------------------------
    target_cap_h = 56.0
    ds_path_h, next_x_h = text_to_svg_paths(font_ds, "DS", start_x=280, baseline_y=124, target_cap_height=target_cap_h, tracking=0.5)
    gap_ds_conh_h = 16.0
    conh_path_h, _ = text_to_svg_paths(font_conh, "Conhecimento", start_x=next_x_h + gap_ds_conh_h, baseline_y=124, target_cap_height=target_cap_h, tracking=0.0)
    sub_path_h, _ = text_to_svg_paths(font_sub, "DI-SANTINNI", start_x=282, baseline_y=168, target_cap_height=18.0, tracking=3.6)
    
    horizontal_svg = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 256" width="960" height="256" role="img" aria-labelledby="title-lockup-h">
  <title id="title-lockup-h">DS Conhecimento — Logotipo Principal Horizontal</title>
  <g id="symbol" transform="translate(48, 32) scale(0.75)">
    <rect x="48" y="48" width="44" height="160" rx="10" fill="#0F766E" />
    <rect x="106" y="106" width="44" height="102" rx="10" fill="#0F766E" />
    <rect x="164" y="150" width="44" height="58" rx="10" fill="#0F766E" />
    <rect x="164" y="48" width="44" height="44" rx="10" fill="#14B8A6" />
  </g>
  <rect x="248" y="60" width="2" height="136" rx="1" fill="#E2E8F0" />
  <g id="wordmark-ds" fill="#0F172A"><path d="{ds_path_h}" /></g>
  <g id="wordmark-conhecimento" fill="#1E293B"><path d="{conh_path_h}" /></g>
  <g id="wordmark-sub" fill="#64748B"><path d="{sub_path_h}" /></g>
</svg>"""

    # -------------------------------------------------------------
    # Stacked / Vertical Lockup (512x512)
    # Centered: Full word "Conhecimento" guaranteed, no truncation!
    # -------------------------------------------------------------
    target_cap_v = 34.0
    gap_ds_conh_v = 12.0
    
    # Measure width
    _, w_ds_v = text_to_svg_paths(font_ds, "DS", start_x=0, baseline_y=0, target_cap_height=target_cap_v, tracking=0.5)
    _, w_conh_v = text_to_svg_paths(font_conh, "Conhecimento", start_x=0, baseline_y=0, target_cap_height=target_cap_v, tracking=0.0)
    total_title_w = w_ds_v + gap_ds_conh_v + w_conh_v
    
    start_title_x = (512.0 - total_title_w) / 2.0
    title_baseline_y = 320.0
    
    ds_path_v, next_x_v = text_to_svg_paths(font_ds, "DS", start_x=start_title_x, baseline_y=title_baseline_y, target_cap_height=target_cap_v, tracking=0.5)
    conh_path_v, end_conh_x = text_to_svg_paths(font_conh, "Conhecimento", start_x=next_x_v + gap_ds_conh_v, baseline_y=title_baseline_y, target_cap_height=target_cap_v, tracking=0.0)
    
    # Subtitle DI-SANTINNI
    sub_cap_v = 14.0
    sub_track_v = 3.2
    _, w_sub_v = text_to_svg_paths(font_sub, "DI-SANTINNI", start_x=0, baseline_y=0, target_cap_height=sub_cap_v, tracking=sub_track_v)
    start_sub_x = (512.0 - w_sub_v) / 2.0
    sub_baseline_y = 376.0
    sub_path_v, _ = text_to_svg_paths(font_sub, "DI-SANTINNI", start_x=start_sub_x, baseline_y=sub_baseline_y, target_cap_height=sub_cap_v, tracking=sub_track_v)

    stacked_svg = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512" role="img" aria-labelledby="title-lockup-v">
  <title id="title-lockup-v">DS Conhecimento — Logotipo Vertical / Stacked</title>
  <!-- Símbolo Aprovado Centralizado (136x136 px, centro x=256, y=148) -->
  <g id="symbol" transform="translate(147.2, 39.2) scale(0.85)">
    <rect x="48" y="48" width="44" height="160" rx="10" fill="#0F766E" />
    <rect x="106" y="106" width="44" height="102" rx="10" fill="#0F766E" />
    <rect x="164" y="150" width="44" height="58" rx="10" fill="#0F766E" />
    <rect x="164" y="48" width="44" height="44" rx="10" fill="#14B8A6" />
  </g>
  <!-- Tipografia Principal: DS Conhecimento (Perfeitamente Centrado e Completo) -->
  <g id="wordmark-ds" fill="#0F172A"><path d="{ds_path_v}" /></g>
  <g id="wordmark-conhecimento" fill="#1E293B"><path d="{conh_path_v}" /></g>
  <!-- Assinatura Institucional DI-SANTINNI -->
  <g id="wordmark-sub" fill="#64748B"><path d="{sub_path_v}" /></g>
</svg>"""

    return horizontal_svg, stacked_svg

# ==============================================================================
# 3. BUILD AND EXPORT PIPELINE
# ==============================================================================

def main():
    print("Generating Master SVGs with Approved Typography (Opção A)...")
    master_symbol_path = os.path.join(SVG_DIR, "ds-conhecimento-symbol.svg")
    master_mono_path = os.path.join(SVG_DIR, "ds-conhecimento-symbol-mono.svg")
    master_small_path = os.path.join(SVG_DIR, "ds-conhecimento-symbol-small.svg")
    master_horizontal_path = os.path.join(SVG_DIR, "ds-conhecimento-horizontal.svg")
    master_stacked_path = os.path.join(SVG_DIR, "ds-conhecimento-stacked.svg")

    with open(master_symbol_path, "w", encoding="utf-8") as f:
        f.write(SYMBOL_MASTER_COLOR)
    with open(master_mono_path, "w", encoding="utf-8") as f:
        f.write(SYMBOL_MASTER_MONO)
    with open(master_small_path, "w", encoding="utf-8") as f:
        f.write(SYMBOL_SMALL_CUT)

    horizontal_svg, stacked_svg = generate_lockups()
    with open(master_horizontal_path, "w", encoding="utf-8") as f:
        f.write(horizontal_svg)
    with open(master_stacked_path, "w", encoding="utf-8") as f:
        f.write(stacked_svg)

    print("Master SVGs written successfully.")

    # 4. Export variants via export_variants.py
    export_py = os.path.join(SKILLS_SCRIPTS, "export_variants.py")
    py_bin = sys.executable

    # 4.1 Export Symbol variants + Web Icons
    print("Exporting Symbol variants...")
    cmd_sym = [
        py_bin, export_py,
        master_symbol_path,
        "--name", "ds-conhecimento-symbol",
        "--title", "DS Conhecimento",
        "--mono", "#0F766E",
        "--icon-bg", "#0F172A",
        "--icon-fg", "white",
        "--web-icons",
        "--favicon-source", master_small_path,
        "--out-dir", SVG_DIR,
        "--png", "32", "64", "128", "256", "512"
    ]
    subprocess.run(cmd_sym, check=True)

    # 4.2 Export Horizontal Lockup variants
    print("Exporting Horizontal Lockup variants...")
    cmd_horiz = [
        py_bin, export_py,
        master_horizontal_path,
        "--name", "ds-conhecimento-horizontal",
        "--title", "DS Conhecimento",
        "--only", "black", "white", "mono",
        "--mono", "#0F766E",
        "--out-dir", SVG_DIR,
        "--png", "320", "640", "1280"
    ]
    subprocess.run(cmd_horiz, check=True)

    # 4.3 Export Stacked Lockup variants
    print("Exporting Stacked Lockup variants...")
    cmd_stack = [
        py_bin, export_py,
        master_stacked_path,
        "--name", "ds-conhecimento-stacked",
        "--title", "DS Conhecimento",
        "--only", "black", "white", "mono",
        "--mono", "#0F766E",
        "--out-dir", SVG_DIR,
        "--png", "256", "512", "1024"
    ]
    subprocess.run(cmd_stack, check=True)

    # Move web icons if they ended up in SVG_DIR
    for f in os.listdir(SVG_DIR):
        if f.startswith("favicon") or f.startswith("apple-touch") or f.startswith("android-chrome") or f.endswith(".ico") or f.endswith(".webmanifest"):
            src = os.path.join(SVG_DIR, f)
            dst = os.path.join(WEB_DIR, f)
            if os.path.exists(dst):
                os.remove(dst)
            os.rename(src, dst)

    # 5. Presentation Spec & Board
    print("Generating Presentation Board with official Opção A assets...")
    spec = {
        "brand": "DS Conhecimento",
        "tagline": "Enterprise Knowledge Platform · Di-Santinni",
        "brief": "Identidade visual aprovada para a plataforma corporativa oficial de gestão de conhecimento, manuais operacionais e governança de procedimentos da Di-Santinni.",
        "adjectives": ["Estruturado", "Confiável", "Modular", "Moderno", "Institucional"],
        "industry": "saas",
        "mockups": ["website", "app-icon", "favicon-tab", "business-card", "signage", "badge"],
        "nav": ["Acervo", "Departamentos", "Procedimentos", "Governança"],
        "brand_color": "#0F766E",
        "tile_color": "#0F172A",
        "greyscale": False,
        "final": True,
        "round": 2,
        "concepts": [
            {
                "name": "DS Conhecimento — Identidade Oficial Aprovada (Opção A)",
                "symbol": "svg/ds-conhecimento-symbol.svg",
                "lockup": "svg/ds-conhecimento-horizontal.svg",
                "stacked": "svg/ds-conhecimento-stacked.svg",
                "avatar": "svg/ds-conhecimento-symbol-small.svg",
                "idea": "Estrutura documental e organização modular por níveis (Matriz em Cascata com Tipografia Plus Jakarta Sans em Hierarquia de Pesos).",
                "rationale": [
                    "Símbolo construído com 4 módulos com proporção áurea que traduzem a taxonomia em cascata da plataforma (Departamentos > Sistemas > Procedimentos).",
                    "Pilar esquerdo representa a estabilidade da governança corporativa; quadrante superior em Teal Vibrante (#14B8A6) simboliza o foco no procedimento homologado.",
                    "Tipografia oficial em Plus Jakarta Sans com contraste hierárquico: DS em ExtraBold (800) para ancoragem de marca e Conhecimento em Medium (500) com acabamento vetorial puro.",
                    "Versão vertical/stacked com cálculo paramétrico de largura, assegurando 100% da visualização da palavra Conhecimento e alinhamento axial com a chancela DI-SANTINNI.",
                    "Perfeita compatibilidade com micro-tamanhos (16px e 24px) através de corte vetorial específico com gaps calibrados que não fecham."
                ]
            }
        ],
        "recommendation": "Conceito B com Tipografia Opção A homologado como marca oficial do DS Conhecimento."
    }

    spec_path = os.path.join(DIST_DIR, "presentation-spec.json")
    with open(spec_path, "w", encoding="utf-8") as f:
        json.dump(spec, f, indent=2, ensure_ascii=False)

    pres_py = os.path.join(SKILLS_SCRIPTS, "presentation_board.py")
    cmd_pres = [
        py_bin, pres_py,
        spec_path,
        "-o", os.path.join(DIST_DIR, "index.html"),
        "--png-dir", SLIDES_DIR
    ]
    subprocess.run(cmd_pres, check=True)

    print("Official Delivery Kit generated successfully!")

if __name__ == "__main__":
    main()
