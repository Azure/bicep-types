// Copyright (c) Microsoft Corporation.
// Licensed under the MIT License.
using System;
using System.Collections.Generic;
using System.Collections.ObjectModel;
using System.Linq;

namespace Azure.Bicep.Types.Concrete;

/// <summary>
/// An opt-in, compiler-only parent relationship on a resource-specific body's parent property.
/// </summary>
public class ResourceParentType : TypeBase
{
    public ResourceParentType(string resourceType, IReadOnlyDictionary<string, string> identifierBindings)
    {
        if (string.IsNullOrWhiteSpace(resourceType) ||
            resourceType.Contains('@') ||
            resourceType.Split('/').Any(segment => string.IsNullOrWhiteSpace(segment)))
        {
            throw new ArgumentException("Expected a parent resource type without an API version.", nameof(resourceType));
        }

        if (identifierBindings is null || identifierBindings.Count == 0 ||
            identifierBindings.Any(binding => string.IsNullOrWhiteSpace(binding.Key) || string.IsNullOrWhiteSpace(binding.Value)))
        {
            throw new ArgumentException("At least one wire-target to parent-identifier binding is required.", nameof(identifierBindings));
        }

        ResourceType = resourceType;
        IdentifierBindings = new ReadOnlyDictionary<string, string>(identifierBindings.ToDictionary(binding => binding.Key, binding => binding.Value));
    }

    /// <summary>The expected parent resource type, excluding the API version.</summary>
    public string ResourceType { get; }

    /// <summary>Top-level wire property names mapped to required parent identifier property names.</summary>
    public IReadOnlyDictionary<string, string> IdentifierBindings { get; }
}
