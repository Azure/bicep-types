# bicep-types

This repo exposes a set of tools for generating Bicep types and type indices, for consumption by the Bicep compiler.

## Resource-specific parent relationships

The C# `ResourceParentType` and TypeScript
`TypeFactory.addResourceParentType(resourceType, identifierBindings)` share this
serialized type-array entry:

```json
{
  "$type": "ResourceParentType",
  "resourceType": "Example/parents",
  "identifierBindings": { "parentKey": "key" }
}
```

Reference this entry from the resource-specific body's `parent` property using
the normal `{ "type": { "$ref": "#/N" }, "flags": 29 }` property format.
`29 = Required | WriteOnly | DeployTimeConstant | Identifier`; omit `Required`
(28) for a relationship that preserves unparented legacy authoring. Do not add
the property to a shared entity body.

`resourceType` excludes the API version. Bindings map top-level compiler-owned
wire targets to required readable scalar parent identifiers. A supporting
compiler validates the relationship and projects the parent's declared
identifying expressions into the ordinary flat provider property bag.

This is a new discriminator, not an optional field on an old type. Unsupported
C# readers reject it during deserialization. CLI behavior must also be tested:
some compiler versions may turn type-loading failures into warnings, so this
contract alone is not a universal minimum-tool-version gate.

`addResourceType` retains this revision's upstream signature
`(name, body, readableScopes, writableScopes, functions?)`. Consumers of the older
`(name, scopeType, readOnlyScopes, body, flags)` signature need their existing
scope-normalization adapter; this feature does not change scope serialization.

## See also

- [Bicep Overview](https://learn.microsoft.com/en-us/azure/azure-resource-manager/bicep/overview)
- [Bicep Repo](https://github.com/Azure/bicep)

## Contributing

This project welcomes contributions and suggestions.  Most contributions require you to agree to a
Contributor License Agreement (CLA) declaring that you have the right to, and actually do, grant us
the rights to use your contribution. For details, visit https://cla.opensource.microsoft.com.

When you submit a pull request, a CLA bot will automatically determine whether you need to provide
a CLA and decorate the PR appropriately (e.g., status check, comment). Simply follow the instructions
provided by the bot. You will only need to do this once across all repos using our CLA.

This project has adopted the [Microsoft Open Source Code of Conduct](https://opensource.microsoft.com/codeofconduct/).
For more information see the [Code of Conduct FAQ](https://opensource.microsoft.com/codeofconduct/faq/) or
contact [opencode@microsoft.com](mailto:opencode@microsoft.com) with any additional questions or comments.

## Trademarks

This project may contain trademarks or logos for projects, products, or services. Authorized use of Microsoft 
trademarks or logos is subject to and must follow 
[Microsoft's Trademark & Brand Guidelines](https://www.microsoft.com/en-us/legal/intellectualproperty/trademarks/usage/general).
Use of Microsoft trademarks or logos in modified versions of this project must not cause confusion or imply Microsoft sponsorship.
Any use of third-party trademarks or logos are subject to those third-party's policies.