/**
 * Le fond fantomatique du voile, peint par la carte graphique : une brume qui
 * roule, et des silhouettes drapées qui s'y forment puis s'y défont.
 *
 * Rien à charger et rien à garder en mémoire : ni image, ni vidéo, un shader.
 */
import { eclatDuVoile, fantomesA } from '@shared/fantomes'

const SOMMETS = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`

const PIXELS = `
precision highp float;
uniform float uT;
uniform float uRatio;
uniform float uEclat;
/* x, y, taille, présence — et la graine de chacun. */
uniform vec4 uF[3];
uniform float uG[3];
varying vec2 vUv;

/* Comme smoothstep, mais permis aussi en descente (a > b), ce que GLSL ne garantit pas. */
float pente(float a, float b, float x) {
  float k = clamp((x - a) / (b - a), 0.0, 1.0);
  return k * k * (3.0 - 2.0 * k);
}
float tire(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float bruit(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(tire(i), tire(i + vec2(1.0, 0.0)), f.x),
             mix(tire(i + vec2(0.0, 1.0)), tire(i + vec2(1.0, 1.0)), f.x), f.y);
}
float nuee(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * bruit(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3;
    a *= 0.5;
  }
  return v;
}

/* La silhouette : une tête, un drapé qui s'évase, un bas qui s'effiloche. */
float spectre(vec2 q, float g) {
  float bas = pente(0.0, -1.3, q.y);
  /* Le drapé flotte, d'autant plus qu'on descend ; tout tremble un peu. */
  q.x += sin(q.y * 3.2 + uT * 0.7 + g) * 0.13 * bas;
  q += (vec2(bruit(q * 5.0 + g + uT * 0.35), bruit(q * 5.0 - g - uT * 0.3)) - 0.5) * (0.05 + 0.16 * bas);

  /* La tête et les épaules se fondent l'une dans l'autre, sous un même linceul. */
  float tete = length(q * vec2(1.18, 0.88)) - 0.19;
  float epaules = 0.07 + 0.2 * pente(0.0, -0.55, q.y) + 0.12 * bas;
  float corps = max(abs(q.x) - epaules, q.y + 0.02);
  float k = clamp(0.5 + 0.5 * (corps - tete) / 0.2, 0.0, 1.0);
  float d = mix(corps, tete, k) - 0.2 * k * (1.0 - k);
  float forme = pente(0.07, -0.13, d);

  /* Les plis du drap, puis le bas qui se perd dans la brume. */
  float plis = 0.35 + 0.65 * bruit(vec2(q.x * 13.0 + g, q.y * 1.4 + uT * 0.22));
  float fin = pente(-1.7, -0.25, q.y + 0.5 * (bruit(vec2(q.x * 9.0 + g, uT * 0.3)) - 0.5));
  forme *= mix(1.0, plis, pente(-0.1, -0.4, q.y)) * fin;

  /* Le visage, pâle, au fond d'un capuchon plus sombre. */
  vec2 v = q + vec2(0.0, 0.035);
  float visage = pente(0.165, 0.085, length(v * vec2(1.25, 0.82)));
  forme *= mix(0.42, 1.0, max(visage, pente(-0.2, -0.5, q.y) * 0.75));

  /* Deux orbites creuses, inclinées, et une bouche qui s'étire. */
  vec2 o = vec2(abs(q.x) - 0.056, q.y - 0.012);
  o.y += o.x * 0.35;
  float yeux = pente(0.056, 0.008, length(o * vec2(1.0, 0.82)));
  float bouche = pente(0.052, 0.006, length((q + vec2(0.0, 0.125)) * vec2(1.35, 0.55)));
  return forme * (1.0 - 0.96 * max(yeux, bouche));
}

void main() {
  vec2 p = vec2(vUv.x * uRatio, vUv.y);
  float t = uT * 0.035;

  /* La brume, tordue par elle-même, plus épaisse vers le sol. */
  vec2 tors = vec2(nuee(p * 1.7 + vec2(t, -t * 0.6)), nuee(p * 1.7 + vec2(5.2 - t, 1.3 + t * 0.4)));
  float brume = nuee(p * 2.1 + tors * 1.9 + vec2(-t * 1.4, t * 0.5));
  brume = pente(0.28, 0.82, brume) * mix(1.0, 0.42, pente(0.0, 0.85, vUv.y));

  vec3 c = vec3(0.012, 0.017, 0.024);
  c += vec3(0.20, 0.30, 0.34) * brume;

  for (int i = 0; i < 3; i++) {
    vec4 f = uF[i];
    if (f.w < 0.004) continue;
    vec2 q = (p - vec2(f.x * uRatio, f.y)) / f.z;
    /* Loin de lui, rien à calculer. */
    if (abs(q.x) > 1.4 || q.y > 1.1 || q.y < -2.1) continue;
    float halo = exp(-3.2 * length(q * vec2(1.0, 0.5) + vec2(0.0, 0.2)));
    halo *= pente(1.4, 0.7, abs(q.x)) * pente(1.1, 0.5, q.y);
    float s = spectre(q, uG[i]) * (0.72 + 0.5 * brume);
    c += f.w * (vec3(0.42, 0.56, 0.58) * s + vec3(0.05, 0.10, 0.12) * halo);
  }

  /* Les bords s'éteignent ; un grain d'un niveau casse les paliers du sombre. */
  vec2 b = vUv - 0.5;
  c *= 1.0 - 1.15 * dot(b, b);
  c += (tire(gl_FragCoord.xy + fract(uT)) - 0.5) / 200.0;
  gl_FragColor = vec4(max(c, 0.0) * uEclat, 1.0);
}`

/** La toile ne dépasse pas cette largeur : agrandie, la brume n'en est que plus douce. */
const LARGEUR_MAX = 960

export interface PeintreFantomes {
  taille(largeur: number, hauteur: number): void
  /** `t` : le temps du voile, en secondes. */
  peindre(t: number): void
  fermer(): void
}

/** `null` si la carte graphique ne suit pas : le voile garde alors son dégradé. */
export function peintreFantomes(toile: HTMLCanvasElement): PeintreFantomes | null {
  const gl = toile.getContext('webgl', { alpha: false, antialias: false, depth: false })
  if (!gl) return null
  const prog = gl.createProgram()
  if (!prog) return null
  for (const [type, source] of [
    [gl.VERTEX_SHADER, SOMMETS],
    [gl.FRAGMENT_SHADER, PIXELS]
  ] as const) {
    const s = gl.createShader(type)
    if (!s) return null
    gl.shaderSource(s, source)
    gl.compileShader(s)
    gl.attachShader(prog, s)
  }
  gl.linkProgram(prog)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null
  gl.useProgram(prog)

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const aPos = gl.getAttribLocation(prog, 'aPos')
  gl.enableVertexAttribArray(aPos)
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0)

  const u = (nom: string): WebGLUniformLocation | null => gl.getUniformLocation(prog, nom)
  const [uT, uRatio, uEclat, uF, uG] = [u('uT'), u('uRatio'), u('uEclat'), u('uF'), u('uG')]

  return {
    taille(largeur, hauteur) {
      const k = Math.min(1, LARGEUR_MAX / Math.max(1, largeur))
      toile.width = Math.max(1, Math.round(largeur * k))
      toile.height = Math.max(1, Math.round(hauteur * k))
      gl.viewport(0, 0, toile.width, toile.height)
    },
    peindre(t) {
      const f = fantomesA(t)
      gl.uniform1f(uT, t)
      gl.uniform1f(uRatio, toile.width / toile.height)
      gl.uniform1f(uEclat, eclatDuVoile(t))
      gl.uniform4fv(uF, f.flatMap((x) => [x.x, x.y, x.taille, x.presence]))
      gl.uniform1fv(uG, f.map((x) => x.graine))
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
    fermer() {
      /* Rendre le contexte tout de suite : le navigateur n'en garde que seize. */
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    }
  }
}
