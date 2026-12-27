// Display-referred inks. Read the scene before filmic tone mapping so lamp
// yellow, body paint and signal reds remain distinct even in deep shadow.
export const printShader = `
  precision highp float;
  uniform sampler2D tDiffuse;
  uniform vec2 texel;
  varying vec2 vUv;
  const vec3 navy = vec3(.022,.126,.168);
  const vec3 teal = vec3(.21,.435,.44);
  const vec3 paper = vec3(1.,.891,.684);
  const vec3 gold = vec3(1.,.70,.035);
  const vec3 red = vec3(.827,.239,.102);
  const vec3 weights = vec3(.23,.66,.11);

  float tone(vec3 c) { return sqrt(clamp(dot(c,weights),0.,1.)); }
  float grain(vec2 p) {
    vec3 h = fract(p.xyx * vec3(.1031,.11369,.13787));
    h += dot(h,h.yzx + 19.19);
    return fract((h.x+h.y)*h.z);
  }
  void main() {
    vec2 px = gl_FragCoord.xy;
    vec3 c = texture2D(tDiffuse,vUv).rgb;
    vec3 n = texture2D(tDiffuse,vUv+vec2(0.,texel.y)).rgb;
    vec3 s = texture2D(tDiffuse,vUv-vec2(0.,texel.y)).rgb;
    vec3 e = texture2D(tDiffuse,vUv+vec2(texel.x,0.)).rgb;
    vec3 w = texture2D(tDiffuse,vUv-vec2(texel.x,0.)).rgb;
    float l = tone(c);
    // Flat colour inside shapes, a narrow line on the dark side of an edge.
    float hi = max(max(tone(n),tone(s)),max(tone(e),tone(w)));
    float edge = smoothstep(.087,.22,hi-l);
    vec3 avg = c*.5 + (n+s+e+w)*.125;
    float v = mix(tone(avg),l,edge);
    float fibre = grain(px);
    vec2 cell = fract(vec2(px.x+px.y,px.x-px.y)/6.)-.5;
    float dots = .4 - length(cell);
    float screen = dots * .102 + (fibre-.5)*.014;
    vec3 color = mix(navy,teal,smoothstep(.142,.164,v+screen));
    color = mix(color,paper,smoothstep(.285,.309,v+screen));
    // Red enamel and brick occupy a separate plate from yellow window light.
    float vermilion = smoothstep(.014,.047,c.r-1.94*c.g);
    float amber = smoothstep(.017,.068,c.r-c.b*1.62) * smoothstep(.086,.157,c.g);
    color = mix(color,red,vermilion);
    color = mix(color,gold,amber * (1.-smoothstep(.82,1.,v)));
    if (c.g > 1.55*c.r && c.g > 1.35*c.b && c.g > .17) color = vec3(.35,.76,.58);
    color = mix(color, navy, edge * .94);
    // Scattered ink voids in the darkest plates and irregular paper tooth.
    color = mix(color,paper,step(.996,fibre)*.34);
    color += (fibre-.5)*.071 + (grain(floor(px*.53))-.5)*.038;
    gl_FragColor = vec4(color,1.);
  }`
