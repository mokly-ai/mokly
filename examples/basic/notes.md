# Basic Example Notes

These screens are synthetic fixtures for exercising Mokly. They are not
application product designs.

## Intentional Implementation Differences

These presentation differences between the mockups and the served shell are
intentional:

- The served example groups the demo routes under Example. Its siblings
  follow the folder ordering contract.
- Live Browse always shows All/Changes. It reports unavailable Changes when
  Git evidence cannot be prepared; artboards depict explicit fixture states.
- The served tag chips and tag control are buttons that announce their state —
  a pressed chip for the entered tag, an expanded control for the open panel —
  and the panel is hidden until it is opened. The artboards instead use native
  link semantics to open authored tag states; selected chips and picker
  visibility are part of the destination screen.
- There is no separate Review section or standalone comparison command. Design
  links use the current file-derived catalogue paths.
- Difference mockups use CSS blending, as does the served comparison; no pixel
  percentages or invented diff metrics appear. Classification and impact facts
  come from the comparison engine in the runtime and from synthetic fixture data
  in these design references.
