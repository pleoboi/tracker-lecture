import { ImageResponse } from "next/og";

export const size        = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: 180,
          height: 180,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          // Dégradé violet (iOS applique ses propres coins arrondis, pas de transparence)
          background: "#723fd1",
        }}
      >
        {/* Nuage blanc centré, occupe ~72% de la largeur */}
        <svg viewBox="0 0 179.13 87.23" width="130" height="63" xmlns="http://www.w3.org/2000/svg">
          <g fill="#e8ecef">
            <path d="M171.83,49.38c-6.47-2.9-14.3,3.06-17.48,13.31-3.18,10.25-.51,20.91,5.96,23.81,6.47,2.9,14.29-3.06,17.47-13.31C180.97,62.94,178.3,52.28,171.83,49.38Z" />
            <path d="M133.09,13.09c-10.98-4.93-23.95,3.19-31.27,18.5-.28.6-1.59.12-1.65-.61-1.1-13.73-6.93-25.13-16.29-29.32-14.63-6.56-32.32,6.91-39.52,30.09q-.91,2.95-1.54,5.92c-.14.65-1.39.34-1.64-.4-1.98-5.87-5.45-10.41-10.12-12.51-10.68-4.78-23.59,5.05-28.84,21.97-5.25,16.91-.86,34.51,9.82,39.29,1.65.74,3.35,1.09,5.07,1.16v.05h100.05,0c14.69,0,22.42-10.84,27.6-27.5C150.99,39.65,145.77,18.77,133.09,13.09Z" />
          </g>
        </svg>
      </div>
    ),
    { width: 180, height: 180 }
  );
}
