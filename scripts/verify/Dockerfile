# The tools that read Topologue's export formats, in one image, so every format can be checked the same way
# on a laptop and in CI. Build it, then run it with the repository mounted:
#   docker build -t topo-verify scripts/verify
#   docker run --rm -v "$PWD":/repo -v topo-verify-node:/repo/node_modules -e HOME=/tmp topo-verify
# The tools are only here to check exports. They are not part of Topologue.
FROM golang:1.25-bookworm AS goat
# Built from the tagged source with its go.sum, which Go checks.
RUN git clone --quiet --depth 1 --branch v0.5.1 https://github.com/blampe/goat /src \
    && cd /src && go build -mod=readonly -o /out/goat ./cmd/goat

FROM rust:1-bookworm AS svgbob
RUN cargo install svgbob_cli --version 0.7.6 --locked --root /out

FROM node:24.22.3-bookworm
ARG TARGETARCH

RUN apt-get update && apt-get install --yes --no-install-recommends \
      default-jre-headless graphviz plantuml ditaa libxml2-utils \
      texlive-latex-base texlive-latex-extra texlive-pictures librsvg2-bin chromium fonts-liberation unzip \
      python3 python3-pip python3-venv gcc make curl ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# A current PlantUML: the one in Debian is from 2020 and has no C4 library.
RUN curl -fsSL --proto '=https' --tlsv1.2 -o /opt/plantuml.jar https://repo1.maven.org/maven2/net/sourceforge/plantuml/plantuml/1.2025.4/plantuml-1.2025.4.jar \
    && echo "1e7964277a6c3907c640af5d584364d42a2ec86aae7d608ea52d2f45fb281c13  /opt/plantuml.jar" | sha256sum -c -

# d2, with the checksum from its release
RUN case "$TARGETARCH" in arm64) sum=fe0223eaa34336154766bbf945507cab79abfc91c8ad0f9a94f08fd4ec8d1ef5;; *) sum=8daa31858e841345798c8b1ab54ef815f07b3f4318f39e764784d23178124001; TARGETARCH=amd64;; esac \
    && curl -fsSL --proto '=https' --tlsv1.2 -o /tmp/d2.tgz "https://github.com/terrastruct/d2/releases/download/v0.12.0/d2-v0.12.0-linux-${TARGETARCH}.tar.gz" \
    && echo "$sum  /tmp/d2.tgz" | sha256sum -c - \
    && mkdir /tmp/d2 && tar -xzf /tmp/d2.tgz -C /tmp/d2 --strip-components=1 && make -C /tmp/d2 install && rm -rf /tmp/d2 /tmp/d2.tgz

# Structurizr CLI
RUN curl -fsSL --proto '=https' --tlsv1.2 -o /tmp/s.zip https://github.com/structurizr/cli/releases/download/v2025.11.09/structurizr-cli.zip \
    && mkdir /opt/structurizr && unzip -q /tmp/s.zip -d /opt/structurizr && rm /tmp/s.zip
ENV PATH="/opt/structurizr:${PATH}"

COPY --from=goat /out/goat /usr/local/bin/goat
COPY --from=svgbob /out/bin/svgbob_cli /usr/local/bin/svgbob

# blockdiag, seqdiag, actdiag and nwdiag
RUN python3 -m venv /opt/diag && /opt/diag/bin/pip install --no-cache-dir blockdiag==3.0.0 seqdiag==3.0.0 actdiag==3.0.0 nwdiag==3.0.0 'pillow<10' 'setuptools<70' funcparserlib==1.0.1 webcolors==1.13
ENV PATH="/opt/diag/bin:${PATH}"

RUN mkdir -p /repo/node_modules && chown -R node:node /repo
USER node
WORKDIR /repo
ENTRYPOINT ["/repo/scripts/verify/run.sh"]
