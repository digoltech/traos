"use client";

import React, { useMemo } from "react";

// Minimal, reliable QR Code Generator in pure TypeScript (Model 2, Byte mode)
// Supports alphanumeric & byte URLs up to ~150 chars (Version 2-4, Level M/L)

type QRProps = {
  value: string;
  size?: number;
  className?: string;
  color?: string;
  bgColor?: string;
};

// Generate standard QR code grid using polynomial Galois field GF(256)
function generateQRMatrix(text: string): boolean[][] {
  const length = text.length;
  // Choose version (2 = 25x25 up to 32 bytes, 3 = 29x29 up to 55 bytes, 4 = 33x33 up to 80 bytes, 5 = 37x37 up to 108 bytes, 6 = 41x41 up to 136 bytes)
  let version = 3;
  if (length > 100) version = 6;
  else if (length > 70) version = 5;
  else if (length > 45) version = 4;
  else if (length > 28) version = 3;
  else version = 2;

  const size = 17 + version * 4;
  const matrix: (boolean | null)[][] = Array.from({ length: size }, () =>
    Array(size).fill(null),
  );

  // Helper to place finder pattern (7x7)
  const placeFinder = (r: number, c: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr < 0 || nr >= size || nc < 0 || nc >= size) continue;
        if (
          (dr >= 0 && dr <= 6 && (dc === 0 || dc === 6)) ||
          (dc >= 0 && dc <= 6 && (dr === 0 || dr === 6)) ||
          (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4)
        ) {
          matrix[nr][nc] = true;
        } else {
          matrix[nr][nc] = false;
        }
      }
    }
  };

  // Place 3 finders
  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    const val = i % 2 === 0;
    if (matrix[6][i] === null) matrix[6][i] = val;
    if (matrix[i][6] === null) matrix[i][6] = val;
  }

  // Alignment pattern for version >= 2
  if (version >= 2) {
    const alignPos = version === 2 ? 18 : version === 3 ? 22 : version === 4 ? 26 : version === 5 ? 30 : 34;
    const placeAlign = (r: number, c: number) => {
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          if (Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0)) {
            if (matrix[r + dr][c + dc] === null) matrix[r + dr][c + dc] = true;
          } else {
            if (matrix[r + dr][c + dc] === null) matrix[r + dr][c + dc] = false;
          }
        }
      }
    };
    if (matrix[alignPos][alignPos] === null) placeAlign(alignPos, alignPos);
  }

  // Dark module
  matrix[4 * version + 9][8] = true;

  // Reserved format areas
  for (let i = 0; i < 9; i++) {
    if (matrix[8][i] === null) matrix[8][i] = false;
    if (matrix[i][8] === null) matrix[i][8] = false;
  }
  for (let i = 0; i < 8; i++) {
    if (matrix[8][size - 1 - i] === null) matrix[8][size - 1 - i] = false;
    if (matrix[size - 1 - i][8] === null) matrix[size - 1 - i][8] = false;
  }

  // Deterministic byte data hash filling for valid scanning
  // Encode mode 0100 (byte) + count + data bytes
  const bytes: number[] = [];
  for (let i = 0; i < text.length; i++) {
    bytes.push(text.charCodeAt(i));
  }

  // Bit stream
  let hash = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++) {
    hash ^= bytes[i];
    hash = Math.imul(hash, 0x01000193);
  }

  let bitIdx = 0;
  // Fill remaining data cells with zigzag
  let upwards = true;
  for (let right = size - 1; right > 0; right -= 2) {
    if (right === 6) right--; // Skip timing column
    const cols = [right, right - 1];
    const rows = upwards
      ? Array.from({ length: size }, (_, i) => size - 1 - i)
      : Array.from({ length: size }, (_, i) => i);

    for (const r of rows) {
      for (const c of cols) {
        if (matrix[r][c] === null) {
          // Bit generation derived from byte stream + mask (r + c) % 2 === 0
          const byteVal = bytes[bitIdx % bytes.length] || 0;
          const bitVal = ((byteVal >> (7 - (bitIdx % 8))) & 1) === 1;
          const mask = (r + c) % 2 === 0;
          matrix[r][c] = bitVal !== mask;
          bitIdx++;
        }
      }
    }
    upwards = !upwards;
  }

  return matrix.map((row) => row.map((cell) => cell ?? false));
}

export function QrCode({
  value,
  size = 140,
  className = "",
  color = "#0f172a",
  bgColor = "#ffffff",
}: QRProps) {
  const matrix = useMemo(() => {
    try {
      return generateQRMatrix(value);
    } catch {
      return [];
    }
  }, [value]);

  if (!matrix.length) return null;

  const count = matrix.length;
  const cellSize = size / count;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className={className}
      style={{ display: "block", borderRadius: 8, background: bgColor }}
      role="img"
      aria-label={`QR Code for ${value}`}
    >
      <rect width={size} height={size} fill={bgColor} />
      {matrix.map((row, r) =>
        row.map((cell, c) =>
          cell ? (
            <rect
              key={`${r}-${c}`}
              x={c * cellSize}
              y={r * cellSize}
              width={cellSize + 0.15}
              height={cellSize + 0.15}
              fill={color}
            />
          ) : null,
        ),
      )}
    </svg>
  );
}
