// Hand-drawn illustrations for the real-life applications. They use theme colours, so they
// work in light and dark mode, and are decorative (the text beside them says the same).

const Frame = ({ children, label }) => (
  <svg className="illus" viewBox="0 0 320 190" role="img" aria-label={label}>
    <rect className="il-bg" width="320" height="190" rx="14" />
    {children}
  </svg>
);

/** A government office receiving complaints in several languages, with one flagged. */
export function GovernanceArt() {
  return (
    <Frame label="A government office receiving public complaints, one of them flagged">
      <rect className="il-soft" x="60" y="150" width="150" height="10" rx="2" />
      <path className="il-main" d="M70 70 L135 40 L200 70 Z" />
      <rect className="il-card" x="76" y="74" width="118" height="76" rx="3" />
      {[88, 112, 136, 160].map((x) => <rect key={x} className="il-soft" x={x} y="84" width="12" height="66" rx="2" />)}
      <circle className="il-accent" cx="135" cy="58" r="6" />
      <g transform="translate(212 34)">
        <rect className="il-card il-line" width="86" height="34" rx="9" />
        <text className="il-text" x="12" y="22">शिकायत</text>
      </g>
      <g transform="translate(222 80)">
        <rect className="il-card il-line" width="76" height="30" rx="9" />
        <text className="il-text" x="11" y="20">तक्रार</text>
      </g>
      <g transform="translate(212 122)">
        <rect className="il-card il-line" width="86" height="30" rx="9" />
        <text className="il-text" x="10" y="20">Complaint</text>
      </g>
      <g transform="translate(290 26)">
        <circle className="il-alert" r="11" />
        <text className="il-alert-text" y="5" textAnchor="middle">!</text>
      </g>
      <path className="il-line il-dash" d="M200 60 C 208 50, 206 46, 212 48 M200 100 L222 96 M200 130 L212 136" fill="none" />
    </Frame>
  );
}

/** A news screen whose stories are joined into a small network of people and places. */
export function MediaArt() {
  return (
    <Frame label="News articles turned into a network of people and places">
      <rect className="il-card il-line" x="26" y="30" width="130" height="130" rx="8" />
      <rect className="il-main" x="38" y="42" width="106" height="12" rx="3" />
      {[64, 76, 88, 100, 112, 124, 136].map((y, i) => <rect key={y} className="il-soft" x="38" y={y} width={i % 3 === 2 ? 70 : 106} height="6" rx="3" />)}
      <path className="il-arrow" d="M168 95 h22 m-7 -7 l7 7 l-7 7" fill="none" />
      {[[238, 60, 214, 112], [238, 60, 272, 108], [214, 112, 272, 108], [272, 108, 258, 154], [214, 112, 258, 154], [238, 60, 290, 44]].map(([a, b, c, d]) => (
        <line key={`${a}${b}${c}${d}`} className="il-edge" x1={a} y1={b} x2={c} y2={d} />
      ))}
      <circle className="il-n1" cx="238" cy="60" r="13" />
      <circle className="il-n2" cx="214" cy="112" r="10" />
      <circle className="il-n3" cx="272" cy="108" r="11" />
      <rect className="il-n4" x="249" y="145" width="18" height="18" rx="3" />
      <circle className="il-n2" cx="290" cy="44" r="7" />
    </Frame>
  );
}

/** Study material sorted into topics and concepts. */
export function EducationArt() {
  return (
    <Frame label="Study material organised into topics and concepts">
      <path className="il-card il-line" d="M40 60 Q 85 46 130 62 L130 150 Q 85 136 40 150 Z" />
      <path className="il-card il-line" d="M130 62 Q 175 46 220 60 L220 150 Q 175 136 130 150 Z" />
      {[76, 90, 104, 118].map((y) => <line key={y} className="il-soft-line" x1="52" y1={y} x2="118" y2={y - 4} />)}
      {[76, 90, 104, 118].map((y) => <line key={y} className="il-soft-line" x1="142" y1={y - 4} x2="208" y2={y} />)}
      <path className="il-main" d="M95 36 L135 22 L175 36 L135 50 Z" />
      <path className="il-line" d="M175 36 v16" fill="none" />
      {[['Python', 252, 56], ['AI', 280, 98], ['Data', 248, 140]].map(([t, x, y]) => (
        <g key={t} transform={`translate(${x} ${y})`}>
          <rect className="il-chip" x="-30" y="-13" width="60" height="26" rx="13" />
          <text className="il-text" textAnchor="middle" y="5">{t}</text>
        </g>
      ))}
      <path className="il-line il-dash" d="M220 80 L222 60 M220 100 L250 98 M220 130 L218 140" fill="none" />
    </Frame>
  );
}

/** A public kiosk showing the same information in several Indian languages. */
export function KioskArt() {
  return (
    <Frame label="A public information kiosk showing several Indian languages">
      <rect className="il-main" x="104" y="24" width="112" height="120" rx="10" />
      <rect className="il-card" x="114" y="34" width="92" height="84" rx="5" />
      <rect className="il-soft" x="148" y="144" width="24" height="20" />
      <rect className="il-main" x="120" y="164" width="80" height="8" rx="3" />
      {[['अ', 128, 62], ['ગ', 162, 62], ['த', 194, 62], ['A', 128, 98], ['ক', 162, 98], ['ਪ', 194, 98]].map(([c, x, y]) => (
        <text key={c} className="il-glyph" x={x} y={y} textAnchor="middle">{c}</text>
      ))}
      {[[50, 60], [264, 70], [58, 128], [270, 134]].map(([x, y], i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          <circle className="il-n1" r="11" />
          <path className="il-card" d="M-14 26 a14 12 0 0 1 28 0 Z" />
        </g>
      ))}
    </Frame>
  );
}
