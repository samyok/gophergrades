export const TRAFFIC_LIGHT_ID = "trafficLight";

// The red-to-green fill of the grade area charts. An element rather than a
// component, because satori does not render components inside an svg.
export const trafficLightGradient = (
  <linearGradient id={TRAFFIC_LIGHT_ID} x1={"0"} y1={"0.5"} x2={"1"} y2={"0.5"}>
    <stop offset={"0%"} stopColor={"#ff0000"} />
    <stop offset={"40.5%"} stopColor={"#ec6c17"} />
    <stop offset={"50%"} stopColor={"#e89029"} />
    <stop offset={"65%"} stopColor={"#ecc94b"} />
    <stop offset={"80%"} stopColor={"#ecc94b"} />
    <stop offset={"85%"} stopColor={"#c0c246"} />
    <stop offset={"90%"} stopColor={"#93ba41"} />
    <stop offset={"95%"} stopColor={"#38a169"} />
    <stop offset={"100%"} stopColor={"#38a169"} />
  </linearGradient>
);

// Defines the gradient once per page, so that every chart on it can refer to
// it instead of carrying its own copy.
export const SharedTrafficLightGradient = () => (
  <svg width={0} height={0} style={{ position: "absolute" }} aria-hidden>
    <defs>{trafficLightGradient}</defs>
  </svg>
);
