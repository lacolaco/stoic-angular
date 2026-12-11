import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import type ts from 'typescript';

type AngularExport = 'Component' | 'Directive' | 'Injectable' | 'Service' | 'Inject' | 'inject' | 'forwardRef' | 'InjectionToken' | 'HttpClient';

const decorators = new Set<AngularExport>(['Component', 'Directive', 'Injectable', 'Service', 'Inject']);

interface PackageManifest {
  name?: string;
  exports?: Record<string, { types?: string }>;
}

function findPackageDirectory(fileName: string): string | undefined {
  let directory = dirname(fileName);
  while (!existsSync(resolve(directory, 'package.json'))) {
    const parent = dirname(directory);
    if (parent === directory) {
      return undefined;
    }
    directory = parent;
  }
  return directory;
}

/** Matches a type's defining symbol against the public Angular entry point's exports. */
export function resolveAngularSymbols(program: ts.Program) {
  const checker = program.getTypeChecker();
  const manifests = new Map<string, PackageManifest>();
  const entries = new WeakMap<ts.SourceFile, Map<AngularExport, ts.Symbol | undefined>>();

  function resolveExport(file: ts.SourceFile, name: AngularExport): ts.Symbol | undefined {
    const directory = findPackageDirectory(file.fileName);
    if (!directory) {
      return undefined;
    }

    let manifest = manifests.get(directory);
    if (!manifest) {
      const parsed: PackageManifest = JSON.parse(readFileSync(resolve(directory, 'package.json'), 'utf8'));
      manifests.set(directory, parsed);
      manifest = parsed;
    }

    const isHttpClient = name === 'HttpClient';
    if (manifest.name !== (isHttpClient ? '@angular/common' : '@angular/core')) {
      return undefined;
    }

    const types = manifest.exports?.[isHttpClient ? './http' : '.']?.types;
    const source = types ? program.getSourceFile(resolve(directory, types)) : undefined;
    const module = source && checker.getSymbolAtLocation(source);
    const exported = module && checker.getExportsOfModule(module).find((symbol) => symbol.name === name);
    return exported && checker.getTypeOfSymbol(exported).getSymbol();
  }

  return (type: ts.Type, name: AngularExport): boolean => {
    const symbol = type.getSymbol();
    const symbolName = decorators.has(name) ? `${name}Decorator` : name;
    if (symbol?.name !== symbolName) {
      return false;
    }

    return symbol.getDeclarations()?.some((declaration) => {
      const file = declaration.getSourceFile();
      let exports = entries.get(file);
      if (!exports) {
        exports = new Map();
        entries.set(file, exports);
      }
      if (!exports.has(name)) {
        exports.set(name, resolveExport(file, name));
      }
      return exports.get(name) === symbol;
    }) ?? false;
  };
}
