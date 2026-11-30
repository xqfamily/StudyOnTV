/* ==========================================================================
 * 学一会 · 内置 10 套儿童绘本 SVG 动态微动画场景（严格 ES5，兼容 Android 5+ WebView）
 * ========================================================================== */
(function () {
  'use strict';

  var SCENES = {
    dino: '<svg viewBox="0 0 640 210" xmlns="http://www.w3.org/2000/svg">' +
      '<defs><linearGradient id="gDino" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#1e3a5f"/><stop offset="100%" stop-color="#14532d"/></linearGradient></defs>' +
      '<rect width="640" height="210" rx="18" fill="url(#gDino)"/>' +
      '<circle class="svg-pulse" cx="545" cy="48" r="24" fill="#fde047" opacity="0.9"/>' +
      '<g class="svg-float"><ellipse cx="140" cy="44" rx="34" ry="13" fill="#fff" opacity="0.22"/><ellipse cx="164" cy="40" rx="22" ry="11" fill="#fff" opacity="0.22"/></g>' +
      '<path d="M0 168 Q160 120 340 162 T640 156 L640 210 L0 210 Z" fill="#166534"/>' +
      '<path d="M0 182 Q220 154 460 180 T640 176 L640 210 L0 210 Z" fill="#15803d"/>' +
      '<g class="svg-sway" style="transform-origin:320px 168px;">' +
        '<ellipse cx="305" cy="140" rx="46" ry="28" fill="#4ade80"/>' +
        '<circle cx="352" cy="108" r="24" fill="#4ade80"/>' +
        '<rect x="330" y="114" width="22" height="32" rx="10" fill="#4ade80"/>' +
        '<path d="M262 146 Q230 150 222 134 Q242 134 264 134 Z" fill="#22c55e"/>' +
        '<circle cx="360" cy="103" r="4" fill="#0f172a"/><circle cx="361" cy="102" r="1.5" fill="#fff"/>' +
        '<path d="M350 116 Q360 122 370 115" stroke="#0f172a" stroke-width="2.5" fill="none" stroke-linecap="round"/>' +
        '<polygon points="320,104 328,96 333,108" fill="#facc15"/>' +
        '<polygon points="300,112 308,104 314,115" fill="#facc15"/>' +
        '<polygon points="282,122 288,113 295,124" fill="#facc15"/>' +
        '<rect x="282" y="156" width="14" height="20" rx="6" fill="#22c55e"/>' +
        '<rect x="316" y="156" width="14" height="20" rx="6" fill="#22c55e"/>' +
      '</g>' +
      '<g class="svg-twinkle"><circle cx="430" cy="86" r="4" fill="#fef08a"/><circle cx="210" cy="84" r="3" fill="#fef08a"/></g>' +
      '</svg>',

    starry: '<svg viewBox="0 0 640 210" xmlns="http://www.w3.org/2000/svg">' +
      '<defs><linearGradient id="gStar" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#0f172a"/><stop offset="100%" stop-color="#1e1b4b"/></linearGradient></defs>' +
      '<rect width="640" height="210" rx="18" fill="url(#gStar)"/>' +
      '<g class="svg-pulse"><path d="M510 38 A32 32 0 1 0 546 84 A24 24 0 1 1 510 38 Z" fill="#fde68a"/></g>' +
      '<g class="svg-twinkle"><circle cx="90" cy="42" r="3.5" fill="#fef08a"/><circle cx="180" cy="64" r="2.5" fill="#e0f2fe"/><circle cx="270" cy="34" r="4" fill="#fde047"/><circle cx="370" cy="56" r="3" fill="#fff"/><circle cx="440" cy="32" r="2.5" fill="#fef08a"/><circle cx="580" cy="96" r="3" fill="#fff"/></g>' +
      '<g class="svg-float"><ellipse cx="220" cy="96" rx="46" ry="15" fill="#6366f1" opacity="0.28"/><ellipse cx="250" cy="92" rx="30" ry="12" fill="#818cf8" opacity="0.28"/></g>' +
      '<path d="M0 165 Q180 135 360 165 T640 160 L640 210 L0 210 Z" fill="#1e293b"/>' +
      '<path d="M0 182 Q240 160 480 184 T640 178 L640 210 L0 210 Z" fill="#0f172a"/>' +
      '</svg>',

    forest: '<svg viewBox="0 0 640 210" xmlns="http://www.w3.org/2000/svg">' +
      '<defs><linearGradient id="gFor" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#0c4a6e"/><stop offset="100%" stop-color="#065f46"/></linearGradient></defs>' +
      '<rect width="640" height="210" rx="18" fill="url(#gFor)"/>' +
      '<circle class="svg-pulse" cx="96" cy="48" r="22" fill="#fde047" opacity="0.88"/>' +
      '<path d="M0 172 Q200 142 400 172 T640 166 L640 210 L0 210 Z" fill="#047857"/>' +
      '<g class="svg-sway" style="transform-origin:160px 175px;"><rect x="153" y="135" width="14" height="40" fill="#78350f"/><polygon points="160,64 120,142 200,142" fill="#10b981"/><polygon points="160,92 128,150 192,150" fill="#059669"/></g>' +
      '<g class="svg-sway" style="transform-origin:480px 175px;"><rect x="473" y="130" width="14" height="45" fill="#78350f"/><polygon points="480,58 438,140 522,140" fill="#34d399"/><polygon points="480,88 446,148 514,148" fill="#10b981"/></g>' +
      '<g class="svg-float"><circle cx="310" cy="112" r="14" fill="#f9a8d4"/><circle cx="332" cy="112" r="14" fill="#f9a8d4"/><circle cx="321" cy="112" r="6" fill="#fef08a"/></g>' +
      '</svg>',

    ocean: '<svg viewBox="0 0 640 210" xmlns="http://www.w3.org/2000/svg">' +
      '<defs><linearGradient id="gSea" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#0369a1"/><stop offset="100%" stop-color="#0c4a6e"/></linearGradient></defs>' +
      '<rect width="640" height="210" rx="18" fill="url(#gSea)"/>' +
      '<path class="svg-float" d="M0 72 Q80 56 160 72 T320 72 T480 72 T640 72 L640 210 L0 210 Z" fill="#0284c7" opacity="0.45"/>' +
      '<g class="svg-drive"><ellipse cx="290" cy="126" rx="44" ry="24" fill="#38bdf8"/><polygon points="248,126 224,108 224,144" fill="#0ea5e9"/><circle cx="316" cy="120" r="4" fill="#0f172a"/><circle cx="317" cy="119" r="1.5" fill="#fff"/></g>' +
      '<g class="svg-twinkle"><circle cx="360" cy="96" r="5" fill="#e0f2fe" opacity="0.7"/><circle cx="378" cy="76" r="3.5" fill="#e0f2fe" opacity="0.6"/><circle cx="140" cy="110" r="4" fill="#bae6fd" opacity="0.6"/></g>' +
      '<path d="M0 184 Q180 166 360 186 T640 180 L640 210 L0 210 Z" fill="#ca8a04" opacity="0.55"/>' +
      '</svg>',

    space: '<svg viewBox="0 0 640 210" xmlns="http://www.w3.org/2000/svg">' +
      '<defs><linearGradient id="gSpc" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#090d1f"/><stop offset="100%" stop-color="#312e81"/></linearGradient></defs>' +
      '<rect width="640" height="210" rx="18" fill="url(#gSpc)"/>' +
      '<g class="svg-twinkle"><circle cx="80" cy="40" r="3" fill="#fff"/><circle cx="170" cy="150" r="2.5" fill="#fde047"/><circle cx="520" cy="50" r="3.5" fill="#fff"/><circle cx="460" cy="158" r="2.5" fill="#93c5fd"/><circle cx="240" cy="36" r="2" fill="#fff"/></g>' +
      '<circle cx="120" cy="110" r="28" fill="#fb923c"/><ellipse cx="120" cy="110" rx="48" ry="10" fill="none" stroke="#fed7aa" stroke-width="4" opacity="0.7"/>' +
      '<g class="svg-float"><path d="M320 44 C344 70 344 120 338 140 L302 140 C296 120 296 70 320 44 Z" fill="#f8fafc"/><path d="M320 44 C332 58 338 72 340 82 L300 82 C302 72 308 58 320 44 Z" fill="#ef4444"/><circle cx="320" cy="104" r="11" fill="#38bdf8" stroke="#cbd5e1" stroke-width="3"/><polygon points="302,126 286,148 304,142" fill="#ef4444"/><polygon points="338,126 354,148 336,142" fill="#ef4444"/><polygon class="svg-pulse" points="310,142 330,142 320,172" fill="#facc15"/></g>' +
      '</svg>',

    truck: '<svg viewBox="0 0 640 210" xmlns="http://www.w3.org/2000/svg">' +
      '<defs><linearGradient id="gTrk" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#1e3a8a"/><stop offset="100%" stop-color="#334155"/></linearGradient></defs>' +
      '<rect width="640" height="210" rx="18" fill="url(#gTrk)"/>' +
      '<circle class="svg-pulse" cx="550" cy="46" r="20" fill="#fde047"/>' +
      '<rect x="0" y="164" width="640" height="46" fill="#475569"/>' +
      '<rect x="40" y="184" width="60" height="6" rx="3" fill="#facc15" opacity="0.7"/>' +
      '<rect x="180" y="184" width="60" height="6" rx="3" fill="#facc15" opacity="0.7"/>' +
      '<rect x="340" y="184" width="60" height="6" rx="3" fill="#facc15" opacity="0.7"/>' +
      '<rect x="500" y="184" width="60" height="6" rx="3" fill="#facc15" opacity="0.7"/>' +
      '<g class="svg-drive"><rect x="230" y="102" width="108" height="52" rx="10" fill="#f59e0b"/><rect x="336" y="114" width="54" height="40" rx="8" fill="#fbbf24"/><rect x="348" y="120" width="32" height="18" rx="4" fill="#bae6fd"/><circle cx="264" cy="158" r="18" fill="#0f172a"/><circle cx="264" cy="158" r="8" fill="#94a3b8"/><circle cx="362" cy="158" r="18" fill="#0f172a"/><circle cx="362" cy="158" r="8" fill="#94a3b8"/></g>' +
      '</svg>',

    spring: '<svg viewBox="0 0 640 210" xmlns="http://www.w3.org/2000/svg">' +
      '<defs><linearGradient id="gSpr" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#0284c7"/><stop offset="100%" stop-color="#059669"/></linearGradient></defs>' +
      '<rect width="640" height="210" rx="18" fill="url(#gSpr)"/>' +
      '<circle class="svg-pulse" cx="105" cy="48" r="24" fill="#fef08a"/>' +
      '<g class="svg-float"><ellipse cx="470" cy="48" rx="36" ry="13" fill="#fff" opacity="0.35"/><ellipse cx="496" cy="44" rx="22" ry="11" fill="#fff" opacity="0.35"/></g>' +
      '<path d="M0 164 Q200 130 420 164 T640 156 L640 210 L0 210 Z" fill="#10b981"/>' +
      '<g class="svg-sway" style="transform-origin:220px 170px;"><line x1="220" y1="170" x2="220" y2="112" stroke="#065f46" stroke-width="5"/><circle cx="220" cy="100" r="10" fill="#f472b6"/><circle cx="208" cy="110" r="10" fill="#f472b6"/><circle cx="232" cy="110" r="10" fill="#f472b6"/><circle cx="220" cy="110" r="7" fill="#fde047"/></g>' +
      '<g class="svg-sway" style="transform-origin:410px 174px;"><line x1="410" y1="174" x2="410" y2="118" stroke="#065f46" stroke-width="5"/><circle cx="410" cy="106" r="10" fill="#fb923c"/><circle cx="398" cy="116" r="10" fill="#fb923c"/><circle cx="422" cy="116" r="10" fill="#fb923c"/><circle cx="410" cy="116" r="7" fill="#fef08a"/></g>' +
      '</svg>',

    rain: '<svg viewBox="0 0 640 210" xmlns="http://www.w3.org/2000/svg">' +
      '<defs><linearGradient id="gRain" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#1e3a8a"/><stop offset="100%" stop-color="#0f766e"/></linearGradient></defs>' +
      '<rect width="640" height="210" rx="18" fill="url(#gRain)"/>' +
      '<path d="M130 180 A190 150 0 0 1 510 180" fill="none" stroke="#f87171" stroke-width="10" opacity="0.85"/>' +
      '<path d="M142 180 A178 138 0 0 1 498 180" fill="none" stroke="#fbbf24" stroke-width="10" opacity="0.85"/>' +
      '<path d="M154 180 A166 126 0 0 1 486 180" fill="none" stroke="#4ade80" stroke-width="10" opacity="0.85"/>' +
      '<path d="M166 180 A154 114 0 0 1 474 180" fill="none" stroke="#60a5fa" stroke-width="10" opacity="0.85"/>' +
      '<g class="svg-float"><ellipse cx="150" cy="166" rx="48" ry="20" fill="#e2e8f0" opacity="0.9"/><ellipse cx="490" cy="166" rx="48" ry="20" fill="#e2e8f0" opacity="0.9"/></g>' +
      '</svg>',

    school: '<svg viewBox="0 0 640 210" xmlns="http://www.w3.org/2000/svg">' +
      '<defs><linearGradient id="gSch" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#1d4ed8"/><stop offset="100%" stop-color="#1e293b"/></linearGradient></defs>' +
      '<rect width="640" height="210" rx="18" fill="url(#gSch)"/>' +
      '<circle class="svg-pulse" cx="540" cy="46" r="22" fill="#fde047"/>' +
      '<rect x="0" y="168" width="640" height="42" fill="#15803d"/>' +
      '<rect x="210" y="88" width="220" height="82" rx="8" fill="#fef3c7"/>' +
      '<polygon points="196,90 320,38 444,90" fill="#ef4444"/>' +
      '<rect x="298" y="122" width="44" height="48" rx="6" fill="#92400e"/>' +
      '<rect x="234" y="108" width="38" height="30" rx="4" fill="#38bdf8"/>' +
      '<rect x="368" y="108" width="38" height="30" rx="4" fill="#38bdf8"/>' +
      '<circle cx="320" cy="70" r="10" fill="#fde047"/>' +
      '</svg>',

    home: '<svg viewBox="0 0 640 210" xmlns="http://www.w3.org/2000/svg">' +
      '<defs><linearGradient id="gHom" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#312e81"/><stop offset="100%" stop-color="#1e293b"/></linearGradient></defs>' +
      '<rect width="640" height="210" rx="18" fill="url(#gHom)"/>' +
      '<rect x="240" y="34" width="160" height="106" rx="12" fill="#0f172a" stroke="#94a3b8" stroke-width="5"/>' +
      '<line x1="320" y1="34" x2="320" y2="140" stroke="#94a3b8" stroke-width="4"/>' +
      '<line x1="240" y1="87" x2="400" y2="87" stroke="#94a3b8" stroke-width="4"/>' +
      '<circle class="svg-pulse" cx="364" cy="60" r="14" fill="#fde68a"/>' +
      '<g class="svg-twinkle"><circle cx="270" cy="56" r="3" fill="#fff"/><circle cx="294" cy="72" r="2.5" fill="#fde047"/></g>' +
      '<rect x="90" y="148" width="460" height="44" rx="14" fill="#475569"/>' +
      '<rect x="120" y="134" width="84" height="24" rx="10" fill="#fef3c7"/>' +
      '<circle class="svg-pulse" cx="516" cy="116" r="24" fill="#fbbf24" opacity="0.28"/>' +
      '<polygon points="502,102 530,102 536,126 496,126" fill="#fde047"/>' +
      '<rect x="513" y="126" width="6" height="22" fill="#cbd5e1"/>' +
      '</svg>'
  };

  function render(sceneId, customSvg) {
    if (customSvg && String(customSvg).indexOf('<svg') >= 0) {
      return String(customSvg);
    }
    return SCENES[sceneId] || SCENES.forest;
  }

  window.SOTV_STORY_SCENES = {
    render: render,
    ids: ['dino', 'forest', 'starry', 'ocean', 'space', 'truck', 'spring', 'rain', 'school', 'home']
  };
})();
