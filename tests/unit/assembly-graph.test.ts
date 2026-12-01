import { describe, expect, it } from 'vitest';
import { AssemblyGraph, parentOf } from '../../src/hardware/AssemblyGraph';
import { emptyBuildState } from '../../src/hardware/BuildState';

describe('AssemblyGraph', () => {
  it('exige los padres físicos antes de cada componente', () => {
    const graph = new AssemblyGraph(emptyBuildState());
    expect(parentOf('cpu')).toBe('motherboard');
    expect(parentOf('cooler')).toBe('cpu');
    expect(graph.canInstall('cpu')).toBe(false);
    expect(graph.installPart('cpu', 'cpu-kestrel-780')).toBe(false);
    expect(graph.installPart('case', 'case-vela-m2')).toBe(true);
    expect(graph.installPart('motherboard', 'mb-nord-atx')).toBe(true);
    expect(graph.canInstall('cpu')).toBe(true);
    expect(graph.installPart('cpu', 'cpu-kestrel-780')).toBe(true);
    expect(graph.installPart('cooler', 'cooler-vertice-240')).toBe(true);
  });

  it('rechaza una pieza de categoría incorrecta sin mutar el guardado', () => {
    const graph = new AssemblyGraph(emptyBuildState());
    graph.installPart('case', 'case-vela-m2');
    expect(graph.installPart('motherboard', 'ram-veda-16')).toBe(false);
    expect(graph.snapshot.motherboardId).toBeNull();
  });

  it('los cables aparecen sólo cuando PSU y destino existen', () => {
    const graph = new AssemblyGraph(emptyBuildState());
    graph.installPart('case', 'case-vela-m2');
    graph.installPart('motherboard', 'mb-nord-atx');
    graph.installPart('cpu', 'cpu-kestrel-780');
    expect(graph.canInstall('atx24')).toBe(false);
    graph.installPart('psu', 'psu-forja-650');
    expect(graph.canInstall('atx24')).toBe(true);
    expect(graph.canInstall('eps8')).toBe(true);
    graph.installPart('atx24', 'cable-atx24');
    graph.installPart('eps8', 'cable-eps8');
    expect(graph.snapshot.cables).toEqual({ atx24: true, eps8: true, pcie8: false });
  });

  it('enlaza dos módulos RAM y un SSD sin sustituirlos por duplicado', () => {
    const graph = new AssemblyGraph(emptyBuildState());
    graph.installPart('case', 'case-vela-m2');
    graph.installPart('motherboard', 'mb-nord-atx');
    graph.installPart('ram0', 'ram-veda-16');
    graph.installPart('ram1', 'ram-veda-16');
    graph.installPart('m2', 'ssd-nvme-1t');
    graph.installPart('m2', 'ssd-nvme-1t');
    expect(graph.snapshot.ramIds).toEqual(['ram-veda-16', 'ram-veda-16']);
    expect(graph.snapshot.storageIds).toEqual(['ssd-nvme-1t']);
  });
});
