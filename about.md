---
layout: default
title: About
permalink: /about/
---
# About

<!-- TODO(Daniel): this is framing A from your brief, in your own words from it. Cut and rewrite it. -->
VR and AR research was about making physical and spatial systems comprehensible through an interface.
Observability engineering was about making software systems comprehensible. Computational biology is
about making biological systems comprehensible. Same instinct, three substrates.

## Timeline

<ul class="timeline">
{% for t in site.data.timeline %}
  <li><span class="when">{{ t.when }}</span><span{% if t.link %} class="key"{% endif %}>{% if t.link %}<a href="{{ t.link | relative_url }}">{{ t.what }}</a>{% else %}{{ t.what }}{% endif %}</span></li>
{% endfor %}
</ul>

## Outside work

I teach Latin dance at Carnegie Mellon University's Salsa Club. [Come dance](/salsa/).
