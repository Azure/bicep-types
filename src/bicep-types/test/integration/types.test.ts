// Copyright (c) Microsoft Corporation.
// Licensed under the MIT License.

import path from 'path';
import { existsSync } from 'fs';
import { mkdir, writeFile, readFile } from 'fs/promises';
import { describe, expect, it } from 'vitest';
import { CrossFileTypeReference, FunctionParameter, ObjectTypePropertyFlags, ScopeType, TypeFactory, TypeFile, TypeIndex, TypeSettings, ResourceType, AllExceptExtension, All, NamespaceFunctionParameterFlags, BicepSourceFileKind, NamespaceFunctionType } from '../../src/types';
import { readTypesJson, writeIndexJson, writeTypesJson } from '../../src/writers/json';
import { writeIndexMarkdown, writeMarkdown } from '../../src/writers/markdown';
import { buildIndex } from '../../src/indexer';

// set to true to overwrite baselines
const record = (process.env['BASELINE_RECORD']?.toLowerCase() === 'true');
const baselinesDir = path.resolve(`${__dirname}/baselines`);

describe('types tests', () => {
  it('generates native parent types consumed by the C# baseline loader', async () => {
    const factory = new TypeFactory();
    const parent = factory.addResourceParentType('Example/parents', { parentKey: 'key' });
    const body = factory.addObjectType('ChildBody', {
      key: {
        type: factory.addStringType(),
        flags: ObjectTypePropertyFlags.Required | ObjectTypePropertyFlags.Identifier,
      },
      parent: {
        type: parent,
        flags: ObjectTypePropertyFlags.Required | ObjectTypePropertyFlags.Identifier | ObjectTypePropertyFlags.WriteOnly | ObjectTypePropertyFlags.DeployTimeConstant,
      },
    });
    factory.addUnscopedResourceType('Example/parents/children@v1', body);
    await verifyBaselines(factory, 'native', 'native-parent');
  });

  it('documents objects referenced only through nullable dictionary values', () => {
    const factory = new TypeFactory();
    const identity = factory.addObjectType('UserAssignedIdentity', {});
    const value = factory.addUnionType([identity, factory.addNullType()]);
    const identities = factory.addObjectType('Identities', {}, value);
    factory.addResourceFunctionType('listIdentities', 'Test/accounts', '2024-01-01', identities);

    const markdown = writeMarkdown(factory.types);
    expect(markdown).toContain('[UserAssignedIdentity](#userassignedidentity) | null');
    expect(markdown.match(/^## UserAssignedIdentity$/gm)).toHaveLength(1);
  });

  it('should generated expected json & markdown', async () => {
    const factory = new TypeFactory();

    const props = factory.addObjectType('foo', {
      abc: {
        type: factory.addStringType(),
        flags: ObjectTypePropertyFlags.None,
        description: 'Abc prop'
      },
      def: {
        type: factory.addObjectType("def", {}),
        flags: ObjectTypePropertyFlags.ReadOnly,
        description: 'Def prop'
      },
      ghi: {
        type: factory.addBooleanType(),
        flags: ObjectTypePropertyFlags.WriteOnly,
        description: 'Ghi prop'
      },
      jkl: {
        type: factory.addObjectType("jkl", {}),
        flags: ObjectTypePropertyFlags.Identifier | ObjectTypePropertyFlags.Required,
        description: 'Jkl prop'
      },
      dictType: {
        type: factory.addObjectType('dictType', {},
          factory.addAnyType(),
          true),
        flags: ObjectTypePropertyFlags.None,
        description: 'Dictionary of any'
      },
      arrayType: {
        type: factory.addArrayType(factory.addAnyType(), 1, 10),
        flags: ObjectTypePropertyFlags.None,
        description: 'Array of any'
      },
    });

    const funcArg: FunctionParameter = { name: 'arg', type: factory.addStringType() };
    const funcArg2: FunctionParameter = { name: 'arg2', type: factory.addStringType() };
    const func = factory.addFunctionType([funcArg, funcArg2], factory.addBooleanType());

    // Add a NamespaceFunctionType to test serialization
    factory.addNamespaceFunctionType(
      'binding',
      [
        {
          name: 'bindingKey',
          type: factory.addStringType(),
          description: 'The binding key parameter',
          flags: NamespaceFunctionParameterFlags.Required,
        },
      ],
      factory.addAnyType(),
      'Binding function',
      "[externalInput('binding', parameters('bindingKey'))]",
      BicepSourceFileKind.ParamsFile,
    );

    const res = factory.addResourceType('foo@v1', props, ScopeType.None, ScopeType.None, { doSomething: { type: func } });

    const configFactory = new TypeFactory();
    const configLocation = configFactory.addObjectType('config', {
      configProp: {
        type: factory.addStringType(),
        flags: ObjectTypePropertyFlags.Required,
        description: 'Config property',
      },
    });
    const fallbackRef = configFactory.addResourceType('fallback', configFactory.addObjectType('fallback body', {
      bodyProp: {
        type: factory.addStringType(),
        flags: ObjectTypePropertyFlags.Required,
        description: 'Body property',
      },
    }), ScopeType.None, ScopeType.None);

    const settings: TypeSettings = {
      name: 'Foo',
      isSingleton: true,
      isPreview: true,
      isDeprecated: false,
      version: '0.1.2',
      configurationType: new CrossFileTypeReference('types.json', configLocation.index),
    };

    const fallbackResourceType = new CrossFileTypeReference('types.json', fallbackRef.index);

    await verifyBaselines(factory, 'foo', 'foo', configFactory, settings, fallbackResourceType);
  });

  it('should generated http types', async () => {
    const factory = new TypeFactory();

    const formatType = factory.addUnionType([
      factory.addStringLiteralType("raw"),
      factory.addStringLiteralType("json"),
    ]);

    const props = factory.addObjectType('request@v1', {
      uri: { type: factory.addStringType(), flags: ObjectTypePropertyFlags.Required, description: 'The HTTP request URI to submit a GET request to.' },
      format: { type: formatType, flags: ObjectTypePropertyFlags.None, description: 'How to deserialize the response body.' },
      method: { type: factory.addStringType(undefined, 3), flags: ObjectTypePropertyFlags.None, description: 'The HTTP method to submit request to the given URI.' },
      statusCode: { type: factory.addIntegerType(100, 599), flags: ObjectTypePropertyFlags.ReadOnly, description: 'The status code of the HTTP request.' },
      body: { type: factory.addAnyType(), flags: ObjectTypePropertyFlags.ReadOnly, description: 'The parsed request body.' },
    });
    factory.addResourceType('request@v1', props, ScopeType.None, ScopeType.None);

    await verifyBaselines(factory, 'http/v1', 'http');
  });

  it('should not succeed if record is set to true', () => {
    // This test just ensures the suite doesn't pass in 'record' mode
    expect(record).toBeFalsy();
  });

  it('modern only resource emits modern scopes and omits legacy', async () => {
    const f   = new TypeFactory();
    const obj = f.addObjectType("dummy", {});

    f.addResourceType(
      "modern@v1",
      obj,
      ScopeType.ResourceGroup | ScopeType.Subscription,
      ScopeType.ManagementGroup,
    );

    const json = writeTypesJson(f.types);
    const parsed = JSON.parse(json) as any[];
    const resJson = parsed.find(t => t.name === "modern@v1");

    expect(resJson.writableScopes).toBeDefined();
    expect(resJson.readableScopes).toBeDefined();
    expect(resJson.scopeType).toBeUndefined();
    expect(resJson.readOnlyScopes).toBeUndefined();
    expect(resJson.flags).toBeUndefined();

    const md = writeMarkdown(f.types);
    expect(md).toMatch(/Readable Scope\(s\).*ResourceGroup/);
    expect(md).toMatch(/Readable Scope\(s\).*Subscription/);
    expect(md).toMatch(/Writable Scope\(s\).*ManagementGroup/);
  });

  it('addUnscopedResourceType maps boolean parameters correctly', () => {
    const factory = new TypeFactory();
    const body = factory.addObjectType('testBody', {});

    const readableWritable = factory.addUnscopedResourceType('test1@v1', body, true, true);
    const readableOnly = factory.addUnscopedResourceType('test2@v1', body, true, false);
    const writableOnly = factory.addUnscopedResourceType('test3@v1', body, false, true);
    const neither = factory.addUnscopedResourceType('test4@v1', body, false, false);

    const resource1 = factory.lookupType(readableWritable) as ResourceType;
  expect(resource1.readableScopes).toBe(All);
  expect(resource1.writableScopes).toBe(All);

    const resource2 = factory.lookupType(readableOnly) as ResourceType;
  expect(resource2.readableScopes).toBe(All);
    expect(resource2.writableScopes).toBe(ScopeType.None);

    const resource3 = factory.lookupType(writableOnly) as ResourceType;
    expect(resource3.readableScopes).toBe(ScopeType.None);
  expect(resource3.writableScopes).toBe(All);

    const resource4 = factory.lookupType(neither) as ResourceType;
    expect(resource4.readableScopes).toBe(ScopeType.None);
    expect(resource4.writableScopes).toBe(ScopeType.None);
  });

  it('addUnscopedResourceType defaults to readable=true and writable=true', () => {
    const factory = new TypeFactory();
    const body = factory.addObjectType('testBody', {});

    const defaultBehavior = factory.addUnscopedResourceType('testDefaults@v1', body);

    const resource = factory.lookupType(defaultBehavior) as ResourceType;
  expect(resource.readableScopes).toBe(All);
  expect(resource.writableScopes).toBe(All);
  });
});
 
async function verifyBaselines(factory: TypeFactory, typesPath: string, testName: string, configFactory?: TypeFactory, settings?: TypeSettings, fallbackResourceType?: CrossFileTypeReference) {
  const deserializedTypes = readTypesJson(writeTypesJson(factory.types));
  expect(deserializedTypes).toEqual(factory.types);

  const typeFiles = [{
    relativePath: `${typesPath}/types.json`,
    types: factory.types,
  }];

  const index = buildIndex(typeFiles, console.log, settings, fallbackResourceType);

  if (configFactory) {
    const deserializedTypes = readTypesJson(writeTypesJson(configFactory.types));
    expect(deserializedTypes).toEqual(configFactory.types);

    typeFiles.push({
      relativePath: `types.json`,
      types: configFactory.types,
    });
  }

  await expectFiles(testName, typeFiles, index);
}

async function expectFiles(testName: string, typeFiles: TypeFile[], index: TypeIndex) {
  const baseDir = `${baselinesDir}/${testName}`;
  await expectFileContents(`${baseDir}/index.json`, writeIndexJson(index));
  await expectFileContents(`${baseDir}/index.md`, writeIndexMarkdown(index, typeFiles));
  for (const { types, relativePath } of typeFiles) {
    await expectFileContents(`${baseDir}/${relativePath}`, writeTypesJson(types));
    await expectFileContents(`${baseDir}/${relativePath.substring(0, relativePath.lastIndexOf('.'))}.md`, writeMarkdown(types));
  }
}

async function expectFileContents(filePath: string, contents: string) {
  if (record) {
    await mkdir(path.dirname(filePath), { recursive: true });
    await writeFile(filePath, contents, 'utf-8');
  } else {
    // If these assertions fail, use 'npm run test:fix' to replace the baseline files
    expect(existsSync(filePath)).toBeTruthy();

    const readContents = await readFile(filePath, { encoding: 'utf8' });
    expect(contents).toBe(readContents);
  }
}
