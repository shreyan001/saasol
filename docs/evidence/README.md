# Gate evidence

One file per node per wave: `docs/evidence/wave-<N>/<node>.md`, plus `metrics.json` per wave.

Template:
```
# Evidence: <node> wave <N>
tested-sha: <sha of the commit that was tested>
date: <IST>
command: <exact gate command>
result: PASS or FAIL
output:
<real output, trimmed to the lines that show counts and errors>
```
Rules: commit the evidence in a later commit that names the tested sha; never edit an evidence file after merge; a status claim ("verified") must link to one of these files (STANDARD rule 9). No secrets in the output.
