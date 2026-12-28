// One short-range gather in linear HDR, before aerial perspective. Keep the
// sample radius in metres so a cab handrail doesn't shade a distant building.
// Only visible surfaces participate, without history trails on moving wipers.
export const indirect = `
  uniform vec2 pixel;
  uniform int samples;

  vec3 positionAt(vec2 uv) {
    vec4 h = invProject * vec4(vec3(uv, texture2D(depth,uv).r)*2.-1.,1.);
    return h.xyz / max(h.w,1.e-6);
  }

  vec3 tangentAt(vec3 p, vec2 offset) {
    vec3 a = p - positionAt(vUv-offset);
    vec3 b = positionAt(vUv+offset) - p;
    // At a silhouette take a one-sided difference on the same surface.
    return abs(a.z) < abs(b.z) ? a : b;
  }

  vec3 localLight(vec3 hdr, vec3 p) {
    if (samples == 0 || p.z < -62.) return hdr;
    vec3 n = cross(tangentAt(p,vec2(pixel.x,0.)),tangentAt(p,vec2(0.,pixel.y)));
    n *= inversesqrt(max(1.e-19,dot(n,n)));
    if (dot(n,p)>0.) n=-n;

    float radius = mix(.29,1.9,smoothstep(.6,9.,-p.z));
    float size = min(.22, radius / (-2.*p.z*invProject[1][1]));
    vec2 span = vec2(size*pixel.x/pixel.y,size);
    // Interleaved spiral. Rotate the pattern per pixel, never per frame.
    float noise = fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    float angle = 6.2831853*noise;
    vec2 dir = vec2(cos(angle),sin(angle));
    mat2 golden = mat2(-.737369,.675490,-.675490,-.737369);
    vec3 bounce = vec3(0.);
    float obscured = 0.;
    for(int i=0; i<24; i++) {
      if(i>=samples) break;
      float u=(float(i)+.5)/float(samples);
      vec2 uv = vUv + dir * (pixel*1.5 + span*u*u);
      dir = golden * dir;
      if(any(greaterThan(abs(uv-.5),vec2(.5)))) continue;
      vec3 delta = positionAt(uv)-p;
      float d2 = max(1.e-8,dot(delta,delta));
      // Cosine weighting and a short falloff suppress coplanar self-shadow
      // and reject geometry on the far side of the street.
      float visibility = max(0.,dot(n,delta)*inversesqrt(d2)-.075);
      float weight = visibility * max(0.,1.-d2/(radius*radius));
      vec3 incoming = texture2D(tDiffuse,uv).rgb;
      bounce += weight * min(incoming,vec3(.65));
      obscured += weight;
    }
    float gain = (1.-smoothstep(28.,62.,-p.z))/float(samples);
    vec3 receiver = clamp(sqrt(max(hdr,vec3(0.)))*2.,.09,1.);
    return hdr - min(hdr,vec3(.32))*min(.49,obscured*gain*1.65)
            + receiver*bounce*(gain*.49);
  }
`
