/**
 * La dernière passe de l'ombre en canvas, confiée à la carte graphique.
 *
 * `BrouillardToile` peint ce qu'on voit en gris, puis change ce gris en noir
 * plus ou moins opaque. Ce second temps relisait l'image (`getImageData`, qui
 * force la carte graphique à rendre la main) et refaisait le calcul pixel par
 * pixel en JavaScript : un demi-million de pixels à chaque pas. Sur un PC
 * modeste, plus de 100 ms où la page ne répondait plus, et le pion marchait
 * par à-coups.
 *
 * Ici, la même formule tourne dans un shader : les deux images grises partent
 * telles quelles en textures, rien ne revient au processeur.
 */

const SOMMETS = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`

/* La teinte des lampes passe sous l'ombre, les portes par-dessus ; les deux
   seulement là où l'on voit. Leurs couleurs arrivent déjà multipliées. */
/* La formule de `BrouillardToile`, à l'identique : `cache` est ce qu'on ne
   voit pas ; sur l'inconnu, le noir plein s'ajoute au sombre du déjà-vu. */
const PIXELS = `
precision mediump float;
uniform sampler2D uVu;
uniform sampler2D uJamais;
uniform float uFond;
uniform float uAvecJamais;
uniform sampler2D uTeinte;
uniform sampler2D uPortes;
uniform float uAvecDecor;
varying vec2 vUv;
void main() {
  float vu = texture2D(uVu, vUv).r;
  float cache = 1.0 - vu;
  float a = uFond * cache;
  if (uAvecJamais > 0.5) {
    float n = texture2D(uJamais, vUv).r * cache;
    a = n + a * (1.0 - n);
  }
  vec4 c = vec4(0.0, 0.0, 0.0, a);
  if (uAvecDecor > 0.5) {
    vec4 t = texture2D(uTeinte, vUv) * vu;
    vec4 p = texture2D(uPortes, vUv) * vu;
    c += t * (1.0 - a);
    c = p + c * (1.0 - p.a);
  }
  gl_FragColor = c;
}`

/** La teinte des lampes et les portes, sur fond transparent. */
export interface Decor {
  teinte: HTMLCanvasElement
  portes: HTMLCanvasElement
  /** Les portes ont changé : sans cela, la carte graphique garde les siennes. */
  portesNeuves: boolean
}

export interface PasseOmbre {
  /** Peint l'ombre ; `false` si le contexte s'est perdu (rien n'est dessiné). */
  dessiner(vue: HTMLCanvasElement, jamais: HTMLCanvasElement | null, fond: number, decor?: Decor | null): boolean
  /** Rend le contexte tout de suite : le navigateur n'en garde qu'une poignée. */
  rendre(): void
}

function shader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
  const s = gl.createShader(type)
  if (!s) return null
  gl.shaderSource(s, source)
  gl.compileShader(s)
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    gl.deleteShader(s)
    return null
  }
  return s
}

function texture(gl: WebGLRenderingContext, unite: number): WebGLTexture | null {
  const t = gl.createTexture()
  gl.activeTexture(gl.TEXTURE0 + unite)
  gl.bindTexture(gl.TEXTURE_2D, t)
  /* Des tailles quelconques : WebGL 1 les accepte sans mipmap ni répétition. */
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  return t
}

/**
 * Prépare la passe sur ce canvas, ou `null` si la carte graphique n'est pas
 * disponible — l'appelant garde alors son calcul en JavaScript. Un canvas ne
 * prend qu'une sorte de contexte : celui qui reçoit `null` ici n'a pas été
 * touché, et peut encore servir en 2D.
 */
export function passeOmbre(canvas: HTMLCanvasElement): PasseOmbre | null {
  let gl: WebGLRenderingContext | null = null
  try {
    gl = canvas.getContext('webgl', { premultipliedAlpha: true, antialias: false, depth: false, stencil: false })
  } catch {
    return null
  }
  if (!gl) return null

  const vs = shader(gl, gl.VERTEX_SHADER, SOMMETS)
  const fs = shader(gl, gl.FRAGMENT_SHADER, PIXELS)
  const prog = gl.createProgram()
  if (!vs || !fs || !prog) return null
  gl.attachShader(prog, vs)
  gl.attachShader(prog, fs)
  gl.linkProgram(prog)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null
  gl.useProgram(prog)

  /* Deux triangles qui couvrent tout le canvas. */
  const tampon = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, tampon)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW)
  const aPos = gl.getAttribLocation(prog, 'aPos')
  gl.enableVertexAttribArray(aPos)
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0)

  const texVu = texture(gl, 0)
  const texJamais = texture(gl, 1)
  const texTeinte = texture(gl, 2)
  const texPortes = texture(gl, 3)
  gl.uniform1i(gl.getUniformLocation(prog, 'uTeinte'), 2)
  gl.uniform1i(gl.getUniformLocation(prog, 'uPortes'), 3)
  const uAvecDecor = gl.getUniformLocation(prog, 'uAvecDecor')
  gl.uniform1i(gl.getUniformLocation(prog, 'uVu'), 0)
  gl.uniform1i(gl.getUniformLocation(prog, 'uJamais'), 1)
  const uFond = gl.getUniformLocation(prog, 'uFond')
  const uAvecJamais = gl.getUniformLocation(prog, 'uAvecJamais')
  /* Le haut du canvas en haut de l'image : sans ça, l'ombre serait à l'envers. */
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
  gl.clearColor(0, 0, 0, 0)

  return {
    rendre() {
      gl?.getExtension('WEBGL_lose_context')?.loseContext()
    },
    dessiner(vue, jamais, fond, decor = null) {
      if (!gl || gl.isContextLost()) return false
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, texVu)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, vue)
      if (jamais) {
        gl.activeTexture(gl.TEXTURE1)
        gl.bindTexture(gl.TEXTURE_2D, texJamais)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, jamais)
      }
      if (decor) {
        gl.activeTexture(gl.TEXTURE2)
        gl.bindTexture(gl.TEXTURE_2D, texTeinte)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, decor.teinte)
        if (decor.portesNeuves) {
          gl.activeTexture(gl.TEXTURE3)
          gl.bindTexture(gl.TEXTURE_2D, texPortes)
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, decor.portes)
        }
      }
      gl.uniform1f(uAvecDecor, decor ? 1 : 0)
      gl.uniform1f(uFond, fond)
      gl.uniform1f(uAvecJamais, jamais ? 1 : 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.drawArrays(gl.TRIANGLES, 0, 6)
      return true
    }
  }
}
