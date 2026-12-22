import './CircuitBackdrop.css';

export default function CircuitBackdrop() {
  return (
    <div className="global-circuit-backdrop" aria-hidden="true">
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="gcbCyanEdge" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#38BDF8" stopOpacity="0" />
            <stop offset="22%" stopColor="#7DD3FC" stopOpacity="0.52" />
            <stop offset="78%" stopColor="#38BDF8" stopOpacity="0.42" />
            <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
          </linearGradient>

          <linearGradient id="gcbOrangeEdge" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#F97316" stopOpacity="0" />
            <stop offset="24%" stopColor="#FB923C" stopOpacity="0.46" />
            <stop offset="76%" stopColor="#F97316" stopOpacity="0.36" />
            <stop offset="100%" stopColor="#F97316" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Left outer-margin subtle PCB traces */}
        <g fill="none" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M56 0 V280 L92 316 V590 L58 624 V900" stroke="url(#gcbCyanEdge)" />
          <path d="M28 110 V360 L62 394 V670 L32 700 V900" stroke="url(#gcbOrangeEdge)" />
          <path d="M56 0 V280 L92 316 V590 L58 624 V900" stroke="#BAE6FD" strokeWidth="1.8" className="gcb-pulse-cyan" />
          <path d="M28 110 V360 L62 394 V670 L32 700 V900" stroke="#FED7AA" strokeWidth="1.6" className="gcb-pulse-orange" />
        </g>
        <g fill="#7DD3FC" opacity="0.5">
          <circle cx="92" cy="316" r="2.2" />
          <circle cx="58" cy="624" r="2.2" />
        </g>
        <g fill="#FB923C" opacity="0.48">
          <circle cx="62" cy="394" r="2" />
          <circle cx="32" cy="700" r="2" />
        </g>

        {/* Right outer-margin subtle PCB traces */}
        <g fill="none" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M1384 0 V290 L1348 326 V600 L1382 634 V900" stroke="url(#gcbCyanEdge)" />
          <path d="M1412 100 V350 L1378 384 V660 L1408 690 V900" stroke="url(#gcbOrangeEdge)" />
          <path d="M1384 0 V290 L1348 326 V600 L1382 634 V900" stroke="#BAE6FD" strokeWidth="1.8" className="gcb-pulse-cyan delay-a" />
          <path d="M1412 100 V350 L1378 384 V660 L1408 690 V900" stroke="#FED7AA" strokeWidth="1.6" className="gcb-pulse-orange delay-b" />
        </g>
        <g fill="#7DD3FC" opacity="0.5">
          <circle cx="1348" cy="326" r="2.2" />
          <circle cx="1382" cy="634" r="2.2" />
        </g>
        <g fill="#FB923C" opacity="0.48">
          <circle cx="1378" cy="384" r="2" />
          <circle cx="1408" cy="690" r="2" />
        </g>
      </svg>
    </div>
  );
}
