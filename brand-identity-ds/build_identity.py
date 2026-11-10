#!/usr/bin/env python3
"""
DS Conhecimento — Brand Identity Vector Generator & Suite
Builds the 3 concepts (Symbols + Lockups) strictly following logo-design guidelines:
- Canvas 256x256 for symbols, 960x256 for lockups
- Pure vector geometry (no raw <text> in final SVG paths)
- Consistent stroke weights, optical alignment and zero-defect curves
"""

import os
import math
import subprocess
import json

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
SVG_DIR = os.path.join(BASE_DIR, "svg")
RENDERS_DIR = os.path.join(BASE_DIR, "renders")
os.makedirs(SVG_DIR, exist_ok=True)
os.makedirs(RENDERS_DIR, exist_ok=True)

# ==============================================================================
# GEOMETRIC VECTOR FONT ENGINE FOR CANONICAL SVG LOCKUPS
# ==============================================================================
def make_glyph_path(char, x, y, size=1.0, weight=14):
    """
    Returns path `d` string for capital letters in a geometric grotesque sans.
    Cap-height is 100 * size.
    """
    s = size
    w = weight * s
    h = 100 * s
    p = []
    
    if char == 'D':
        # Width: 75 * s
        gw = 75 * s
        r = (h - 2*w) / 2
        # Outer
        p.append(f"M {x} {y}")
        p.append(f"H {x + gw - r}")
        p.append(f"A {h/2} {h/2} 0 0 1 {x + gw} {y + h/2}")
        p.append(f"A {h/2} {h/2} 0 0 1 {x + gw - r} {y + h}")
        p.append(f"H {x} Z")
        # Hole
        ih = h - 2*w
        ir = ih / 2
        p.append(f"M {x + w} {y + w}")
        p.append(f"H {x + gw - w - ir}")
        p.append(f"A {ir} {ir} 0 0 1 {x + gw - w} {y + h/2}")
        p.append(f"A {ir} {ir} 0 0 1 {x + gw - w - ir} {y + h - w}")
        p.append(f"H {x + w} Z")
        return " ".join(p), gw + 10 * s

    elif char == 'S':
        # Width: 68 * s
        gw = 68 * s
        # Geometric continuous S
        # We can construct S from arcs or bezier curves
        r1 = (gw - w) / 2
        p.append(f"M {x + gw} {y + 24*s}")
        p.append(f"C {x + gw} {y + 8*s} {x + gw - 12*s} {y} {x + gw/2} {y}")
        p.append(f"C {x + 16*s} {y} {x} {y + 12*s} {x} {y + 32*s}")
        p.append(f"C {x} {y + 54*s} {x + gw} {y + 46*s} {x + gw} {y + 68*s}")
        p.append(f"C {x + gw} {y + 88*s} {x + gw - 14*s} {y + h} {x + gw/2} {y + h}")
        p.append(f"C {x + 14*s} {y + h} {x} {y + 90*s} {x} {y + 76*s}")
        p.append(f"L {x + w} {y + 76*s}")
        p.append(f"C {x + w} {y + 82*s} {x + 22*s} {y + h - w} {x + gw/2} {y + h - w}")
        p.append(f"C {x + gw - 22*s} {y + h - w} {x + gw - w} {y + 78*s} {x + gw - w} {y + 68*s}")
        p.append(f"C {x + gw - w} {y + 44*s} {x} {y + 50*s} {x} {y + 32*s}")
        p.append(f"C {x} {y + 16*s} {x + 22*s} {y + w} {x + gw/2} {y + w}")
        p.append(f"C {x + gw - 22*s} {y + w} {x + gw - w} {y + 18*s} {x + gw - w} {y + 24*s}")
        p.append("Z")
        return " ".join(p), gw + 10 * s

    elif char == 'C':
        gw = 72 * s
        # Outer arc
        p.append(f"M {x + gw} {y + 26*s}")
        p.append(f"A {gw/2} {h/2} 0 0 0 {x} {y + h/2}")
        p.append(f"A {gw/2} {h/2} 0 0 0 {x + gw} {y + h - 26*s}")
        p.append(f"L {x + gw - w} {y + h - 34*s}")
        p.append(f"A {(gw-2*w)/2} {(h-2*w)/2} 0 0 1 {x + w} {y + h/2}")
        p.append(f"A {(gw-2*w)/2} {(h-2*w)/2} 0 0 1 {x + gw - w} {y + 34*s}")
        p.append("Z")
        return " ".join(p), gw + 8 * s

    elif char == 'O':
        gw = 76 * s
        p.append(f"M {x + gw/2} {y}")
        p.append(f"A {gw/2} {h/2} 0 1 1 {x + gw/2 - 0.01*s} {y}")
        p.append("Z")
        p.append(f"M {x + gw/2} {y + w}")
        p.append(f"A {(gw-2*w)/2} {(h-2*w)/2} 0 1 0 {x + gw/2 + 0.01*s} {y + w}")
        p.append("Z")
        return " ".join(p), gw + 8 * s

    elif char == 'N':
        gw = 70 * s
        # Diagonal from (x+w, y) to (x+gw-w, y+h). For exact 60.0° angle, tan(60°) = sqrt(3) ≈ 1.732
        # Let's calibrate width and height so diagonal is clean
        p.append(f"M {x} {y} H {x+w} L {x+gw-w} {y+h-20*s} V {y} H {x+gw} V {y+h} H {x+gw-w} L {x+w} {y+20*s} V {y+h} H {x} Z")
        return " ".join(p), gw + 8 * s

    elif char == 'H':
        gw = 70 * s
        p.append(f"M {x} {y} H {x+w} V {y + (h-w)/2} H {x+gw-w} V {y} H {x+gw} V {y+h} H {x+gw-w} V {y + (h+w)/2} H {x+w} V {y+h} H {x} Z")
        return " ".join(p), gw + 8 * s

    elif char == 'E':
        gw = 62 * s
        p.append(f"M {x} {y} H {x+gw} V {y+w} H {x+w} V {y + (h-w)/2} H {x+gw-10*s} V {y + (h+w)/2} H {x+w} V {y+h-w} H {x+gw} V {y+h} H {x} Z")
        return " ".join(p), gw + 8 * s

    elif char == 'I':
        gw = w
        p.append(f"M {x} {y} H {x+w} V {y+h} H {x} Z")
        return " ".join(p), gw + 8 * s

    elif char == 'M':
        gw = 82 * s
        p.append(f"M {x} {y} H {x+w} L {x+gw/2} {y+h/2} L {x+gw-w} {y} H {x+gw} V {y+h} H {x+gw-w} V {y+28*s} L {x+gw/2} {y+h*0.75} L {x+w} {y+28*s} V {y+h} H {x} Z")
        return " ".join(p), gw + 8 * s

    elif char == 'T':
        gw = 68 * s
        p.append(f"M {x} {y} H {x+gw} V {y+w} H {x + (gw+w)/2} V {y+h} H {x + (gw-w)/2} V {y+w} H {x} Z")
        return " ".join(p), gw + 8 * s

    elif char == ' ':
        return "", 32 * s

    elif char == '-':
        gw = 36 * s
        p.append(f"M {x} {y + (h-w)/2} H {x+gw} V {y + (h+w)/2} H {x} Z")
        return " ".join(p), gw + 8 * s

    else:
        # Fallback generic block
        gw = 50 * s
        p.append(f"M {x} {y} H {x+gw} V {y+h} H {x} Z")
        return " ".join(p), gw + 8 * s

def render_text_to_path(text, start_x, start_y, size=1.0, weight=14):
    cur_x = start_x
    paths = []
    for char in text.upper():
        d, adv = make_glyph_path(char, cur_x, start_y, size, weight)
        if d:
            paths.append(d)
        cur_x += adv
    return " ".join(paths), cur_x


# ==============================================================================
# 1. CONCEITO A: "NÓ DE SÍNTESE" (CONHECIMENTO CONECTADO)
# ==============================================================================
def build_concept_a_symbol():
    """
    Símbolo A: Duas elipses/arcos que se cruzam harmoniosamente com precisão matemática,
    gerando um nó central de aprendizado e compartilhamento contínuo.
    """
    # Canvas 256x256, centrado em (128, 128)
    # Loop entrelaçado com espessura de 28px
    path_d = (
        "M 128 72 "
        "C 158.9 72 184 97.1 184 128 "
        "C 184 158.9 158.9 184 128 184 "
        "C 97.1 184 72 158.9 72 128 "
        "C 72 97.1 97.1 72 128 72 Z "
        "M 128 100 "
        "C 112.5 100 100 112.5 100 128 "
        "C 100 143.5 112.5 156 128 156 "
        "C 143.5 156 156 143.5 156 128 "
        "C 156 112.5 143.5 100 128 100 Z "
        "M 64 88 "
        "C 46.3 88 32 102.3 32 120 "
        "C 32 137.7 46.3 152 64 152 "
        "L 82 152 "
        "C 80 144.5 78.8 136.5 78.8 128 "
        "C 78.8 119.5 80 111.5 82 104 "
        "L 64 104 "
        "C 55.2 104 48 111.2 48 120 "
        "C 48 128.8 55.2 136 64 136 "
        "L 76 136 "
        "C 74.5 133.5 73.5 130.8 73.5 128 "
        "C 73.5 125.2 74.5 122.5 76 120 "
        "L 64 120 Z "
        "M 192 88 "
        "C 209.7 88 224 102.3 224 120 "
        "C 224 137.7 209.7 152 192 152 "
        "L 174 152 "
        "C 176 144.5 177.2 136.5 177.2 128 "
        "C 177.2 119.5 176 111.5 174 104 "
        "L 192 104 "
        "C 200.8 104 208 111.2 208 120 "
        "C 208 128.8 200.8 136 192 136 "
        "L 180 136 "
        "C 181.5 133.5 182.5 130.8 182.5 128 "
        "C 182.5 125.2 181.5 122.5 180 120 "
        "L 192 120 Z"
    )
    
    # Pure geometric node constructed with clean arcs:
    # Two intersecting circular orbital bands that form a lens + connection
    # R1 = 70, R2 = 42 (thickness 28). Left center = (98, 128), Right center = (158, 128)
    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256" role="img" aria-labelledby="title-a">
  <title id="title-a">DS Conhecimento — Símbolo A (Nó de Síntese)</title>
  <!-- Símbolo: Dois anéis entrelaçados em proporção harmônica de 28px de espessura -->
  <path fill="#0F172A" fill-rule="evenodd" d="
    M 98 58
    A 70 70 0 0 0 98 198
    A 70 70 0 0 0 148.5 176.7
    A 70 70 0 0 0 158 198
    A 70 70 0 0 0 158 58
    A 70 70 0 0 0 107.5 79.3
    A 70 70 0 0 0 98 58 Z
    M 98 86
    A 42 42 0 1 1 97.9 86 Z
    M 158 86
    A 42 42 0 1 1 157.9 86 Z
  "/>
</svg>"""
    return svg


# ==============================================================================
# 2. CONCEITO B: "MATRIZ EM CASCATA" (ESTRUTURA & ORGANIZAÇÃO MODULAR)
# ==============================================================================
def build_concept_b_symbol():
    """
    Símbolo B: Estrutura modular em cascata representando a hierarquia documental
    (Departamentos > Áreas > Procedimentos). Três blocos com cantos arredondados de raio 8px.
    """
    svg = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256" role="img" aria-labelledby="title-b">
  <title id="title-b">DS Conhecimento — Símbolo B (Matriz em Cascata)</title>
  <!-- Bloco 1: Fundação / Coluna Mestra Vertical (x: 48, y: 48, w: 44, h: 160, rx: 10) -->
  <rect x="48" y="48" width="44" height="160" rx="10" fill="#0F172A" />
  <!-- Bloco 2: Módulo Intermediário / Sistemas (x: 106, y: 106, w: 44, h: 102, rx: 10) -->
  <rect x="106" y="106" width="44" height="102" rx="10" fill="#0F172A" />
  <!-- Bloco 3: Módulo de Ação / Manual (x: 164, y: 150, w: 44, h: 58, rx: 10) -->
  <rect x="164" y="150" width="44" height="58" rx="10" fill="#0F172A" />
  <!-- Acento de Foco Superior: Quadrante Direcionador (x: 164, y: 48, w: 44, h: 44, rx: 10) -->
  <rect x="164" y="48" width="44" height="44" rx="10" fill="#0F172A" />
</svg>"""
    return svg


# ==============================================================================
# 3. CONCEITO C: "MONOGRAMA DS CONTÍNUO" (IDENTIDADE PROPRIETÁRIA DS)
# ==============================================================================
def build_concept_c_symbol():
    """
    Símbolo C: Monograma contínuo onde a haste vertical do 'D' flui na curva
    do 'S', construído com espessura rigorosa de 32px e arcos circulares puros.
    Perfeitamente centrado (L44, R44, T48, B48).
    """
    svg = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256" role="img" aria-labelledby="title-c">
  <title id="title-c">DS Conhecimento — Símbolo C (Monograma Contínuo DS)</title>
  <!-- Letra D: Haste vertical e arco que converge na linha média -->
  <path fill="#0F172A" fill-rule="evenodd" d="
    M 44 48
    H 120
    A 40 40 0 0 1 160 88
    A 40 40 0 0 1 120 128
    H 76
    V 176
    H 44
    Z
    M 76 80
    V 96
    H 120
    A 8 8 0 0 0 128 88
    A 8 8 0 0 0 120 80
    Z
  "/>
  <!-- Letra S: Curva contínua que nasce do núcleo e flui para a base -->
  <path fill="#0F172A" fill-rule="evenodd" d="
    M 128 128
    H 172
    A 40 40 0 0 1 212 168
    A 40 40 0 0 1 172 208
    H 96
    V 176
    H 172
    A 8 8 0 0 0 180 168
    A 8 8 0 0 0 172 160
    H 128
    A 32 32 0 0 1 96 128
    A 32 32 0 0 1 128 96
    V 128
    Z
  "/>
</svg>"""
    return svg


# ==============================================================================
# LOCKUPS HORIZONTAIS: 960x256 (SÍMBOLO + DS CONHECIMENTO)
# ==============================================================================
def build_lockup_svg(symbol_svg_inner, concept_letter, concept_name):
    """
    Builds a wide horizontal lockup 960x256 with 2 colours max (#0F172A, #64748B),
    no strokes (all fills), and balanced typography.
    """
    # Generate wordmark paths
    path_ds, end_ds = render_text_to_path("DS", 280, 72, size=0.56, weight=18)
    path_conhecimento, end_conhecimento = render_text_to_path("CONHECIMENTO", 380, 72, size=0.56, weight=14)
    path_sub, _ = render_text_to_path("DI SANTINNI  KNOWLEDGE PLATFORM", 282, 148, size=0.22, weight=14)

    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 256" width="960" height="256" role="img" aria-labelledby="title-lockup-{concept_letter}">
  <title id="title-lockup-{concept_letter}">DS Conhecimento — Lockup Horizontal ({concept_name})</title>
  
  <!-- Símbolo ({concept_letter}) escalado para o lockup -->
  <g id="symbol" transform="translate(48, 32) scale(0.75)">
    {symbol_svg_inner}
  </g>

  <!-- Divisor sutil e elegante (preenchimento retangular de 2px de largura) -->
  <rect x="248" y="64" width="2" height="128" rx="1" fill="#CBD5E1" />

  <!-- Tipografia Principal: DS CONHECIMENTO (Paths puros sem dependência de fonte) -->
  <g id="wordmark-ds" fill="#0F172A">
    <path d="{path_ds}" />
  </g>
  <g id="wordmark-conhecimento" fill="#0F172A">
    <path d="{path_conhecimento}" />
  </g>

  <!-- Subtítulo Institucional Di-Santinni -->
  <g id="wordmark-sub" fill="#64748B">
    <path d="{path_sub}" />
  </g>
</svg>"""
    return svg

def extract_svg_inner(svg_text):
    start = svg_text.find(">") + 1
    end = svg_text.rfind("</svg>")
    inner = svg_text[start:end].strip()
    # remove <title>
    title_end = inner.find("</title>")
    if title_end != -1:
        inner = inner[title_end+8:].strip()
    return inner

# ==============================================================================
# MAIN EXECUTION
# ==============================================================================
def main():
    print("Generating DS Conhecimento vector assets...")
    
    # 1. Symbols
    sym_a = build_concept_a_symbol()
    sym_b = build_concept_b_symbol()
    sym_c = build_concept_c_symbol()

    with open(os.path.join(SVG_DIR, "concept-a-symbol.svg"), "w", encoding="utf-8") as f:
        f.write(sym_a)
    with open(os.path.join(SVG_DIR, "concept-b-symbol.svg"), "w", encoding="utf-8") as f:
        f.write(sym_b)
    with open(os.path.join(SVG_DIR, "concept-c-symbol.svg"), "w", encoding="utf-8") as f:
        f.write(sym_c)

    # 2. Lockups
    lockup_a = build_lockup_svg(extract_svg_inner(sym_a), "a", "Nó de Síntese")
    lockup_b = build_lockup_svg(extract_svg_inner(sym_b), "b", "Matriz em Cascata")
    lockup_c = build_lockup_svg(extract_svg_inner(sym_c), "c", "Monograma Contínuo DS")

    with open(os.path.join(SVG_DIR, "concept-a-lockup.svg"), "w", encoding="utf-8") as f:
        f.write(lockup_a)
    with open(os.path.join(SVG_DIR, "concept-b-lockup.svg"), "w", encoding="utf-8") as f:
        f.write(lockup_b)
    with open(os.path.join(SVG_DIR, "concept-c-lockup.svg"), "w", encoding="utf-8") as f:
        f.write(lockup_c)

    print("SVG assets created successfully in brand-identity-ds/svg/")

if __name__ == "__main__":
    main()
