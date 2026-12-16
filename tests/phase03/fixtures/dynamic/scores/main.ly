\version "2.26.0"
\include "root-only.ily"
$(ly:parser-include-string (format #f "~ainclude ~s" (integer->char 92) "dynamic.ily"))
\score {
  { \rootMusic \dynamicMusic }
  \layout {}
  \midi {}
}
