export const FALLBACK_FILMS = [
  {
    label: "ethereum",
    title: "Vitalik: An Ethereum Story",
    url: "https://www.youtube.com/watch?v=T4QiSilstV0"
  },
  {
    label: "metropolis",
    title: "Metropolis (1927)",
    url: "https://www.youtube.com/watch?v=_q25QpZXfoU"
  },
  {
    label: "last-man-on-earth-1964",
    title: "The Last Man on Earth (1964)",
    url: "https://www.youtube.com/watch?v=ovXE-vdSAL4"
  },
  {
    label: "teenagers-from-outer-space-1959",
    title: "Teenagers from Outer Space (1959)",
    url: "https://www.youtube.com/watch?v=GTMt4m96_hY"
  },
  {
    label: "voyage-to-the-prehistoric-planet-1965",
    title: "Voyage to the Prehistoric Planet (1965)",
    url: "https://www.youtube.com/watch?v=K1dtqIPlERU"
  },
  {
    label: "plan-9-from-outer-space-1959",
    title: "Plan 9 from Outer Space (1959)",
    url: "https://www.youtube.com/watch?v=qOvo2LlhTbc"
  },
  {
    label: "destination-moon-1950",
    title: "Destination Moon (1950)",
    url: "https://www.youtube.com/watch?v=yJkS-uQnAgE"
  },
  {
    label: "rocketship-x-m-1950",
    title: "Rocketship X-M (1950)",
    url: "https://www.youtube.com/watch?v=WF1CtcjAY2o"
  },
  {
    label: "flight-to-mars-1951",
    title: "Flight to Mars (1951)",
    url: "https://www.youtube.com/watch?v=i7FadU112eU"
  },
  {
    label: "the-phantom-from-10000-leagues-1955",
    title: "The Phantom from 10,000 Leagues (1955)",
    url: "https://www.youtube.com/watch?v=gPJdkZkPb0s"
  }
];

export const CATALOG = Object.fromEntries(
  FALLBACK_FILMS.map((film) => [film.label, film])
);
