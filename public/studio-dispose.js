// Only dispose resources owned by this branch, never pooled scene materials.
export function disposeOwnedBranch(root, resources) {
  const release = (item) => {
    if (item && resources.delete(item)) item.dispose();
  };
  root.traverse((child) => {
    if (child.isInstancedMesh) release(child);
    release(child.geometry);
    for (const material of Array.isArray(child.material) ? child.material : [child.material]) {
      if (!resources.has(material)) continue;
      release(material.map);
      release(material);
    }
  });
}
