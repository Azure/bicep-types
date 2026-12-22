// Copyright (c) Microsoft Corporation.
// Licensed under the MIT License.
using System;
using System.Collections.Generic;
using System.IO;
using System.Text;
using System.Text.Json;
using Azure.Bicep.Types.Concrete;
using Azure.Bicep.Types.Serialization;
using FluentAssertions;
using Microsoft.VisualStudio.TestTools.UnitTesting;

namespace Azure.Bicep.Types.UnitTests;

[TestClass]
public class ResourceParentTypeTests
{
    [TestMethod]
    public void Parent_contract_roundtrips_exact_wire_shape()
    {
        const string json = """
            [{"$type":"ResourceParentType","resourceType":"Example/parents","identifierBindings":{"parentKey":"key"}}]
            """;
        using var input = new MemoryStream(Encoding.UTF8.GetBytes(json));
        var types = TypeSerializer.Deserialize(input);
        var parent = types[0].Should().BeOfType<ResourceParentType>().Subject;
        parent.ResourceType.Should().Be("Example/parents");
        parent.IdentifierBindings.Should().BeEquivalentTo(new Dictionary<string, string> { ["parentKey"] = "key" });
        using var output = new MemoryStream();
        TypeSerializer.Serialize(output, types);
        using var actual = JsonDocument.Parse(output.ToArray());
        using var expected = JsonDocument.Parse(json);
        JsonElement.DeepEquals(actual.RootElement, expected.RootElement).Should().BeTrue();
    }

    [TestMethod]
    [DataRow("Example/parents@v1", """{"parentKey":"key"}""")]
    [DataRow("Example//parents", """{"parentKey":"key"}""")]
    [DataRow("Example/parents", "{}")]
    [DataRow("Example/parents", """{"parentKey":""}""")]
    [DataRow("Example/parents", "null")]
    public void Invalid_parent_contract_is_rejected(string resourceType, string bindings)
    {
        var json = $$"""[{"$type":"ResourceParentType","resourceType":"{{resourceType}}","identifierBindings":{{bindings}}}]""";
        using var input = new MemoryStream(Encoding.UTF8.GetBytes(json));
        Action read = () => TypeSerializer.Deserialize(input);
        read.Should().Throw<ArgumentException>();
    }

    [TestMethod]
    public void Unsupported_parent_kind_is_rejected()
    {
        using var input = new MemoryStream(Encoding.UTF8.GetBytes(
            """[{"$type":"ResourceParentTypeV2","resourceType":"Example/parents","identifierBindings":{"parentKey":"key"}}]"""));
        Action read = () => TypeSerializer.Deserialize(input);
        read.Should().Throw<JsonException>();
    }

    [TestMethod]
    public void Parent_binding_snapshot_does_not_change_with_the_input_dictionary()
    {
        var bindings = new Dictionary<string, string> { ["parentKey"] = "key" };
        var parent = new ResourceParentType("Example/parents", bindings);
        bindings["parentKey"] = "spoof";
        parent.IdentifierBindings["parentKey"].Should().Be("key");
    }
}
