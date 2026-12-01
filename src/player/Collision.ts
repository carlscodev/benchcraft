export interface Rect {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

export interface HorizontalBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

export interface HorizontalPosition {
  x: number;
  z: number;
}

/**
 * Colisión AABB para jugador/silla. El candidato sale por la cara más cercana,
 * de forma que no atraviesa el banco aunque venga por delante o por un lateral.
 */
export function resolveHorizontal(
  next: HorizontalPosition,
  _current: HorizontalPosition,
  padding: number,
  obstacles: readonly Rect[],
  bounds: HorizontalBounds,
): HorizontalPosition {
  let x = Math.max(bounds.minX + padding, Math.min(bounds.maxX - padding, next.x));
  let z = Math.max(bounds.minZ + padding, Math.min(bounds.maxZ - padding, next.z));
  for (const box of obstacles) {
    const left = box.minX - padding;
    const right = box.maxX + padding;
    const back = box.minZ - padding;
    const front = box.maxZ + padding;
    if (x < left || x > right || z < back || z > front) continue;
    const exits = [
      { distance: x - left, axis: 'left' as const },
      { distance: right - x, axis: 'right' as const },
      { distance: front - z, axis: 'front' as const },
      { distance: z - back, axis: 'back' as const },
    ];
    let nearest = exits[0]!;
    for (const candidate of exits) {
      if (candidate.distance < nearest.distance) nearest = candidate;
    }
    if (nearest.axis === 'left') x = left;
    else if (nearest.axis === 'right') x = right;
    else if (nearest.axis === 'front') z = front;
    else z = back;
  }
  return { x, z };
}
