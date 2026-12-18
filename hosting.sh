#!/bin/bash
set -euo pipefail
# Existing Render service invokes npm scripts. Install a verified .NET SDK
# in a temporary directory and include only its runtime in the deployment.
export DOTNET_CLI_TELEMETRY_OPTOUT=1
export DOTNET_NOLOGO=1
export DOTNET_ROOT="${TMPDIR:-/tmp}/ansagan-sdk-8.0.428"
if ! test -x "$DOTNET_ROOT/dotnet"; then
  mkdir -p "$DOTNET_ROOT"
  bundle="$DOTNET_ROOT/sdk.tar.gz"
  curl -fsSL --retry 3 https://builds.dotnet.microsoft.com/dotnet/Sdk/8.0.428/dotnet-sdk-8.0.428-linux-x64.tar.gz -o "$bundle"
  echo "33212bb99a2bf003973d41106c7e8fe94208a12958ff601d4a476be379403c85a7dc9183a6ec64dfb44ded7102965be09f35add1758e68e9251bae7891d7b7bf  $bundle" | sha512sum -c -
  tar xzf "$bundle" -C "$DOTNET_ROOT"
fi
export PATH="$DOTNET_ROOT:$PATH"
if [ "$1" = test ]; then
  dotnet build AnsaganFlowers.sln -c Release --disable-build-servers
  cd Shop
  PORT= SHOP_KEY=build-only dotnet bin/Release/net8.0/Shop.dll --self-test
else
  dotnet publish Shop -c Release --disable-build-servers -o release
  mkdir -p release/runtime
  cp -R "$DOTNET_ROOT"/{dotnet,shared,host,LICENSE.txt,ThirdPartyNotices.txt} release/runtime/
fi
