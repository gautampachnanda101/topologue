---
title: For IoT and network engineers
description: Draw the devices, the network between them and the cloud behind.
---

# For IoT and network engineers

You have hardware at the edge, a network that isn't always there and a cloud stream at the end. You want to see which hardware runs what.

## What you get

- **Devices and gateways.** Sensors and gateways on trucks, a router and an edge function at a depot.
- **The cloud side.** A stream and a time-series store behind the edge.
- **A deployment.** It shows which hardware runs which part.
- **Network diagrams.** The `nwdiag` export draws a deployment as a network. See [formats](../reference/formats.md).

## Try it

```sh
topo serve examples/iot-edge
```

Open the deployment view, then export `nwdiag` and read the file.

> **What it doesn't do**
>
> Topologue draws what you describe. It doesn't read live device data.

See also: [Where it runs](../concepts/deployment.md)
