// Pin runtime nodes in this fresh Emscripten MEMFS instance. Never mutate
// shared MEMFS operation tables. This is filesystem integrity, not a hostile-code sandbox.
export function protectRuntime(FS) {
  const denied = () => {
    throw new FS.ErrnoError(69);
  }; // Emscripten EROFS
  const root = FS.lookupPath('/').node;
  const protectedNames = new Set(['lilypond', 'guile', 'fonts.conf']);
  // Keep the writable workspace/output mounts anchored without sealing their contents.
  const anchoredNames = new Set([...protectedNames, 'input', 'output']);
  const rootOps = root.node_ops;
  root.node_ops = {
    ...rootOps,
    rename(old, dir, name) {
      if (anchoredNames.has(old.name) || (dir === root && anchoredNames.has(name))) denied();
      return rootOps.rename(old, dir, name);
    },
    unlink(parent, name) {
      if (anchoredNames.has(name)) denied();
      return rootOps.unlink(parent, name);
    },
    rmdir(parent, name) {
      if (anchoredNames.has(name)) denied();
      return rootOps.rmdir(parent, name);
    },
  };
  function seal(path) {
    const node = FS.lookupPath(path, {follow: false}).node;
    const directory = FS.isDir(node.mode);
    if (directory)
      for (const name of FS.readdir(path))
        if (name !== '.' && name !== '..') seal(path + '/' + name);
    const ops = node.node_ops;
    node.node_ops = {...ops, setattr: denied};
    if (directory)
      Object.assign(node.node_ops, {
        mknod: denied,
        rename: denied,
        unlink: denied,
        rmdir: denied,
        symlink: denied,
      });
    else {
      const stream = node.stream_ops;
      node.stream_ops = {
        ...stream,
        write: denied,
        allocate: denied,
        ...(stream.mmap
          ? {
              mmap(s, length, position, prot, flags) {
                if (prot & 2 && !(flags & 2)) denied();
                return stream.mmap(s, length, position, prot, flags);
              },
            }
          : {}),
        ...(stream.msync
          ? {
              msync(s, buffer, offset, length, flags) {
                if (!(flags & 2)) denied();
                return stream.msync(s, buffer, offset, length, flags);
              },
            }
          : {}),
      };
    }
  }
  // FS.rename dispatches through the source directory (which may be newly created).
  // Guard destination by resolved parent, including symlink aliases.
  const rename = FS.rename;
  const protectedNode = node => {
    for (let n = node; ; n = n.parent) {
      if (n.parent === root && protectedNames.has(n.name)) return true;
      if (n === n.parent) return false;
    }
  };
  FS.rename = function (from, to) {
    const source = FS.lookupPath(from, {follow: false}).node;
    const parent = FS.lookupPath(to, {parent: true}).node;
    const name = to.split('/').filter(Boolean).at(-1);
    if (
      protectedNode(source) ||
      protectedNode(parent) ||
      (source.parent === root && anchoredNames.has(source.name)) ||
      (parent === root && anchoredNames.has(name))
    )
      denied();
    return rename.call(FS, from, to);
  };
  for (const name of protectedNames) seal('/' + name);
}
