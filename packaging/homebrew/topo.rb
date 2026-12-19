# typed: false
# frozen_string_literal: true

# Template: the release workflow fills in __VERSION__, __BASE__, __CLASS__, __DESC__, __OTHER__ and the __SHA_*__ values
# and commits the result to Formula/topo.rb (Formula/topo-alpha.rb for a pre-release) in gautampachnanda101/homebrew-tap.
class __CLASS__ < Formula
  desc "__DESC__"
  homepage "https://gautampachnanda101.github.io/topologue/"
  version "__VERSION__"
  license "BUSL-1.1"

  conflicts_with "__OTHER__", because: "both install a program called topo"

  on_macos do
    on_intel do
      url "__BASE__/topo_Darwin_x86_64.tar.gz"
      sha256 "__SHA_DARWIN_X86_64__"
    end
    on_arm do
      url "__BASE__/topo_Darwin_arm64.tar.gz"
      sha256 "__SHA_DARWIN_ARM64__"
    end
  end

  on_linux do
    on_intel do
      url "__BASE__/topo_Linux_x86_64.tar.gz"
      sha256 "__SHA_LINUX_X86_64__"
    end
    on_arm do
      url "__BASE__/topo_Linux_arm64.tar.gz"
      sha256 "__SHA_LINUX_ARM64__"
    end
  end

  def install
    bin.install "topo"
  end

  def caveats
    <<~EOS
      Start here:
        topo help
        topo examples --out playground && topo serve playground

      Your settings, a copy of the examples and your workspaces live in ~/.topo:
        topo home --init
    EOS
  end

  test do
    assert_match version.to_s, shell_output("#{bin}/topo --version")
    assert_match "Usage: topo", shell_output("#{bin}/topo --help")
  end
end
