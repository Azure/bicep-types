// Copyright (c) Microsoft Corporation.
// Licensed under the MIT License.
import { describe, expect, it } from 'vitest';
import { ObjectTypePropertyFlags, TypeFactory } from '../src/types';
import { readTypesJson, writeTypesJson } from '../src/writers/json';
import { writeMarkdown } from '../src/writers/markdown';

describe('resource parent contract', () => {
  it('serializes a resource-specific parent property and roundtrips', () => {
    const factory = new TypeFactory();
    const parent = factory.addResourceParentType('Example/parents', { parentKey: 'key' });
    const body = factory.addObjectType('ChildBody', {
      parent: { type: parent, flags: ObjectTypePropertyFlags.Required | ObjectTypePropertyFlags.WriteOnly | ObjectTypePropertyFlags.Identifier | ObjectTypePropertyFlags.DeployTimeConstant },
    });
    const json = writeTypesJson(factory.types);
    expect(JSON.parse(json)).toEqual([
      { $type: 'ResourceParentType', resourceType: 'Example/parents', identifierBindings: { parentKey: 'key' } },
      { $type: 'ObjectType', name: 'ChildBody', properties: { parent: { type: { $ref: '#/0' }, flags: 29 } } },
    ]);
    expect(writeTypesJson(readTypesJson(json))).toBe(json);
    factory.addUnscopedResourceType('Example/parents/children@v1', body);
    expect(writeMarkdown(factory.types)).toContain('resource (Example/parents)');
  });

  it.each([
    ['Example/parents@v1', { parentKey: 'key' }],
    ['Example//parents', { parentKey: 'key' }],
    ['Example/parents', {}],
    ['Example/parents', { parentKey: '' }],
  ])('rejects invalid descriptor %s %j', (resourceType, bindings) => {
    expect(() => new TypeFactory().addResourceParentType(resourceType, bindings)).toThrow();
  });

  it('snapshots the binding dictionary', () => {
    const factory = new TypeFactory();
    const bindings = { parentKey: 'key' };
    factory.addResourceParentType('Example/parents', bindings);
    bindings.parentKey = 'spoof';
    expect(JSON.parse(writeTypesJson(factory.types))[0].identifierBindings).toEqual({ parentKey: 'key' });
  });
});
