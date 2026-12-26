# Fremde Bausteine

| Baustein | Wofür | Lizenz |
|---|---|---|
| [YAMNet](https://www.kaggle.com/models/google/yamnet) von Google | erkennt Geräusche | Apache 2.0 |
| [Liste der Geräuschnamen](https://github.com/tensorflow/models/tree/master/research/audioset/yamnet) von Google | Namen zu YAMNet | Apache 2.0, die Namen stammen aus AudioSet |
| [TensorFlow.js](https://github.com/tensorflow/tfjs) von Google | führt YAMNet im Browser aus | Apache 2.0 |

**Geändert:** Die Gewichte von YAMNet sind hier mit halber Genauigkeit gespeichert, damit sie nur 8 statt 16 MB gross sind. Das macht `werkzeuge/modell-bauen.mjs`.

Der Lizenztext liegt in `public/modell/LIZENZ.txt` und wird mit der App ausgeliefert.
