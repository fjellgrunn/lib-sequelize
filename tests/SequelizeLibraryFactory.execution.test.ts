import { describe, expect, it, vi } from 'vitest';
import { createOptions } from '../src/Options';
import { createSequelizeLibraryFactory } from '../src/SequelizeLibraryFactory';

const { createLibrary } = vi.hoisted(() => ({ createLibrary: vi.fn() }));
vi.mock('../src/SequelizeLibrary', () => ({ createSequelizeLibrary: createLibrary }));

describe('createSequelizeLibraryFactory execution', () => {
  it('passes the original registry, coordinate, models and options to the library', () => {
    const models = [{ name: 'User' }] as any;
    const options = createOptions<any, 'user'>({});
    const registry = {} as any;
    const coordinate = { kta: ['user'] } as any;
    const library = { marker: 'result' };
    createLibrary.mockReturnValueOnce(library);
    const instance = createSequelizeLibraryFactory(models, options)(coordinate, { registry });
    expect(createLibrary).toHaveBeenCalledWith(registry, coordinate, models, options);
    expect(instance).toBe(library);
  });
});
