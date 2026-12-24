# Katalog części: MultiBuild Multiboard (Original)

Plik tworzy `npm run katalog` z `src/systems/multiboard`. Nie edytuj ręcznie.

Pewność: **zmierzony** na prawdziwym elemencie, **z dokumentacji** autora lub publicznego kodu, **założony** przez nas. Dziś żaden wymiar nie jest zmierzony.

## Płytki

### MultiBoard Octagon Plate (Original)

- Status: używana przez planer
- Autor i licencja: MultiBuild, MultiBuild License
- Źródło: Original Octagon Plate Generator
- Długości i rozmiary: X i Y dowolne w generatorze; planer używa do 12 pól
- Pojemność: nie dotyczy
- Mocowanie: 4 wkręty 4,0×15 mm w małych otworach blisko rogów
- Druk: Płasko, bez podpór
- Uwaga: Środkowa: bez obramowania. Krawędziowa: obramowanie z jednego boku. Narożna: z dwóch.

| Wymiar | Wartość | Pewność | Źródło | Uwaga |
|---|---|---|---|---|
| Rozstaw | 25 | z dokumentacji | Core Parts Documentation |  |
| Zaczep po prawej i u góry | 8 | z dokumentacji | Original Octagon Plate Generator | Generator pokazuje 108 mm dla 4 pól. Geometria z mb-parametric daje 7,32 mm; przyjęto większą wartość. |
| Grubość | 6,4 | z dokumentacji | multiboard-parametric-stacked | Źródło pośrednie: autor odczytał wymiar z oficjalnych plików do remiksów. |
| Masa pola [g] | 1,26 | z dokumentacji | Core Parts Documentation | 80,55 g dla płytki 8×8. |
| Największa płytka | 12 | założony | Original Octagon Plate Generator | Filtr biblioteki kończy się na 12 polach. Limitu generatora nie sprawdzono. |

### Medium Plate / Large Plate (Default)

- Status: tylko w katalogu
- Autor i licencja: MultiBuild, MultiBuild License
- Źródło: Plate mounting
- Długości i rozmiary: 1–12 pól w bibliotece
- Pojemność: nie dotyczy
- Mocowanie: 4 wkręty; opcjonalnie Dual Clips co 50 mm
- Druk: Płasko, bez podpór
- Uwaga: Nowa generacja, duże otwory bez gwintu. Zgodność ze snapami Underware niepotwierdzona, więc planer jej nie używa.

| Wymiar | Wartość | Pewność | Źródło | Uwaga |
|---|---|---|---|---|
| Rozstaw | 25 | z dokumentacji | Core Parts Documentation |  |

## Mocowania

### Wkręt 4,0 × 15 mm

- Status: używana przez planer
- Autor i licencja: MultiBuild, MultiBuild License
- Źródło: Plate mounting
- Długości i rozmiary: 15 mm
- Pojemność: nie dotyczy
- Mocowanie: Mały otwór płytki
- Druk: nie dotyczy

| Wymiar | Wartość | Pewność | Źródło | Uwaga |
|---|---|---|---|---|
| Długość | 15 | z dokumentacji | Plate mounting |  |
| Zostaje w płytce | 3 | założony | GridRoute | Ile długości wkręta zostaje w płytce. |
| Sztuk na płytkę | 4 | z dokumentacji | Plate mounting | Opis dotyczy nowych płytek; dokumentacja Underware podaje tyle samo dla starych. |

### Threaded Snap Connector

- Status: używana przez planer
- Autor i licencja: Hands on Katie, BlackjackDuck, CC BY-NC-SA 4.0
- Źródło: Underware 2.0 (QuackWorks)
- Długości i rozmiary: jeden rozmiar
- Pojemność: nie dotyczy
- Mocowanie: Duży otwór płytki i gwint w kanale. Można pod blatem, nośność nieznana.
- Druk: Dzielony, na boku

| Wymiar | Wartość | Pewność | Źródło | Uwaga |
|---|---|---|---|---|
| Odstęp od płytki | 3 | z dokumentacji | Underware 2.0 (QuackWorks) | Odstęp kanału od płytki na snapie. |
| Masa [g] | 2,6 | założony | GridRoute | Szacunek z obrysu. |
| Odstęp między snapami [pola] | 3 | założony | GridRoute | Najwyżej 3 pola między snapami. Źródła nie podają zalecenia. |

### DS Snap (Part A i B)

- Status: tylko w katalogu
- Autor i licencja: MultiBuild, MultiBuild License
- Źródło: Core Parts Documentation
- Długości i rozmiary: jeden rozmiar
- Pojemność: nie dotyczy
- Mocowanie: Łączy sąsiednie płytki, odsuwa je o 6,25 mm
- Druk: jak w pliku
- Uwaga: Niepotrzebny, bo każda płytka jest przykręcona wprost do blatu.

| Wymiar | Wartość | Pewność | Źródło | Uwaga |
|---|---|---|---|---|
| Odsunięcie | 6,25 | z dokumentacji | Core Parts Documentation |  |

### Snapy Moderate / Heavy Weight Bearing

- Status: tylko w katalogu
- Autor i licencja: MultiBuild, MultiBuild License
- Źródło: Core Parts Documentation
- Długości i rozmiary: jeden rozmiar
- Pojemność: nie dotyczy
- Mocowanie: Tylko na ścianę: trzymają w jednym kierunku
- Druk: jak w pliku
- Uwaga: Nie do pracy w dół pod blatem.

## Kanały

### Straight Channel (I)

- Status: używana przez planer
- Autor i licencja: Hands on Katie, BlackjackDuck, CC BY-NC-SA 4.0
- Źródło: Underware 2.0 (QuackWorks)
- Długości i rozmiary: Dowolna liczba pól, w 1–2; H 12–72 mm / 6 mm
- Pojemność: 231 mm² przy wysokości 12 mm i szerokości 1; każde 6 mm wysokości dodaje 126 mm²
- Mocowanie: Threaded Snap Connector w każdym polu osi; w kodzie także wkręt, magnes i mała śruba
- Druk: Płasko, bez podpór

| Wymiar | Wartość | Pewność | Źródło | Uwaga |
|---|---|---|---|---|
| Szerokość zewnętrzna ponad 25·w | 0,034 | z dokumentacji | Underware 2.0 (QuackWorks) | Kanał ma nominalnie 25,034 mm, więc dwa sąsiednie stykają się ściankami. |
| Strata szerokości wewnątrz | 6 | z dokumentacji | Underware 2.0 (QuackWorks) | Wnętrze przy dnie ma 19 mm na szerokość 1. |
| Dno | 3,5 | z dokumentacji | Underware 2.0 (QuackWorks) |  |
| Sufit pokrywy | 2 | z dokumentacji | Underware 2.0 (QuackWorks) |  |
| Wysokość podstawy | 9,63 | z dokumentacji | Underware 2.0 (QuackWorks) |  |
| Wysokość pokrywy (H12) | 10,968 | z dokumentacji | Underware 2.0 (QuackWorks) | Dla wysokości wewnętrznej 12 mm. |
| Wycięcie boczne | 12 | z dokumentacji | Underware 2.0 (QuackWorks) |  |

### L Channel

- Status: używana przez planer
- Autor i licencja: Hands on Katie, BlackjackDuck, CC BY-NC-SA 4.0
- Źródło: Underware 2.0 (QuackWorks)
- Długości i rozmiary: Ramiona od 1 pola; H 12–72 mm / 6 mm
- Pojemność: 231 mm² przy wysokości 12 mm i szerokości 1; każde 6 mm wysokości dodaje 126 mm²
- Mocowanie: Threaded Snap Connector w każdym polu osi; w kodzie także wkręt, magnes i mała śruba
- Druk: Płasko, bez podpór

| Wymiar | Wartość | Pewność | Źródło | Uwaga |
|---|---|---|---|---|
| Szerokość zewnętrzna ponad 25·w | 0,034 | z dokumentacji | Underware 2.0 (QuackWorks) | Kanał ma nominalnie 25,034 mm, więc dwa sąsiednie stykają się ściankami. |
| Strata szerokości wewnątrz | 6 | z dokumentacji | Underware 2.0 (QuackWorks) | Wnętrze przy dnie ma 19 mm na szerokość 1. |
| Dno | 3,5 | z dokumentacji | Underware 2.0 (QuackWorks) |  |
| Sufit pokrywy | 2 | z dokumentacji | Underware 2.0 (QuackWorks) |  |

### T Intersection

- Status: używana przez planer
- Autor i licencja: Hands on Katie, BlackjackDuck, CC BY-NC-SA 4.0
- Źródło: Underware 2.0 (QuackWorks)
- Długości i rozmiary: Stały kształt; H 12–72 mm / 6 mm
- Pojemność: 231 mm² przy wysokości 12 mm i szerokości 1; każde 6 mm wysokości dodaje 126 mm²
- Mocowanie: Threaded Snap Connector w każdym polu osi; w kodzie także wkręt, magnes i mała śruba
- Druk: Płasko, bez podpór

| Wymiar | Wartość | Pewność | Źródło | Uwaga |
|---|---|---|---|---|
| Szerokość zewnętrzna ponad 25·w | 0,034 | z dokumentacji | Underware 2.0 (QuackWorks) | Kanał ma nominalnie 25,034 mm, więc dwa sąsiednie stykają się ściankami. |
| Strata szerokości wewnątrz | 6 | z dokumentacji | Underware 2.0 (QuackWorks) | Wnętrze przy dnie ma 19 mm na szerokość 1. |
| Dno | 3,5 | z dokumentacji | Underware 2.0 (QuackWorks) |  |
| Sufit pokrywy | 2 | z dokumentacji | Underware 2.0 (QuackWorks) |  |
| Ramię | 1 | z dokumentacji | Underware 2.0 (QuackWorks) | Ramiona T i X mają jedno pole. |

### X Intersection

- Status: używana przez planer
- Autor i licencja: Hands on Katie, BlackjackDuck, CC BY-NC-SA 4.0
- Źródło: Underware 2.0 (QuackWorks)
- Długości i rozmiary: Stały kształt; H 12–72 mm / 6 mm
- Pojemność: 231 mm² przy wysokości 12 mm i szerokości 1; każde 6 mm wysokości dodaje 126 mm²
- Mocowanie: Threaded Snap Connector w każdym polu osi; w kodzie także wkręt, magnes i mała śruba
- Druk: Płasko, bez podpór

| Wymiar | Wartość | Pewność | Źródło | Uwaga |
|---|---|---|---|---|
| Szerokość zewnętrzna ponad 25·w | 0,034 | z dokumentacji | Underware 2.0 (QuackWorks) | Kanał ma nominalnie 25,034 mm, więc dwa sąsiednie stykają się ściankami. |
| Strata szerokości wewnątrz | 6 | z dokumentacji | Underware 2.0 (QuackWorks) | Wnętrze przy dnie ma 19 mm na szerokość 1. |
| Dno | 3,5 | z dokumentacji | Underware 2.0 (QuackWorks) |  |
| Sufit pokrywy | 2 | z dokumentacji | Underware 2.0 (QuackWorks) |  |
| Ramię | 1 | z dokumentacji | Underware 2.0 (QuackWorks) | Ramiona T i X mają jedno pole. |

### C Curve Channel

- Status: używana przez planer
- Autor i licencja: Hands on Katie, BlackjackDuck, CC BY-NC-SA 4.0
- Źródło: Underware 2.0 (QuackWorks)
- Długości i rozmiary: Promień 2 lub 3 pola; H 12–72 mm / 6 mm
- Pojemność: 231 mm² przy wysokości 12 mm i szerokości 1; każde 6 mm wysokości dodaje 126 mm²
- Mocowanie: Otwory tylko w polach na końcach
- Druk: Płasko, bez podpór
- Uwaga: Używany, gdy kabel nie zmieści promienia zgięcia w L.

| Wymiar | Wartość | Pewność | Źródło | Uwaga |
|---|---|---|---|---|
| Szerokość zewnętrzna ponad 25·w | 0,034 | z dokumentacji | Underware 2.0 (QuackWorks) | Kanał ma nominalnie 25,034 mm, więc dwa sąsiednie stykają się ściankami. |
| Strata szerokości wewnątrz | 6 | z dokumentacji | Underware 2.0 (QuackWorks) | Wnętrze przy dnie ma 19 mm na szerokość 1. |
| Dno | 3,5 | z dokumentacji | Underware 2.0 (QuackWorks) |  |
| Sufit pokrywy | 2 | z dokumentacji | Underware 2.0 (QuackWorks) |  |

### S Channel

- Status: tylko w katalogu
- Autor i licencja: Hands on Katie, BlackjackDuck, CC BY-NC-SA 4.0
- Źródło: Underware 2.0 (QuackWorks)
- Długości i rozmiary: Przesunięcie 1–10 pól
- Pojemność: 231 mm² przy wysokości 12 mm i szerokości 1; każde 6 mm wysokości dodaje 126 mm²
- Mocowanie: Otwory tylko w polach na końcach
- Druk: Płasko, bez podpór

| Wymiar | Wartość | Pewność | Źródło | Uwaga |
|---|---|---|---|---|
| Szerokość zewnętrzna ponad 25·w | 0,034 | z dokumentacji | Underware 2.0 (QuackWorks) | Kanał ma nominalnie 25,034 mm, więc dwa sąsiednie stykają się ściankami. |
| Strata szerokości wewnątrz | 6 | z dokumentacji | Underware 2.0 (QuackWorks) | Wnętrze przy dnie ma 19 mm na szerokość 1. |
| Dno | 3,5 | z dokumentacji | Underware 2.0 (QuackWorks) |  |
| Sufit pokrywy | 2 | z dokumentacji | Underware 2.0 (QuackWorks) |  |

### Diagonal Channel (Forward, Turn)

- Status: tylko w katalogu
- Autor i licencja: Hands on Katie, BlackjackDuck, CC BY-NC-SA 4.0
- Źródło: Underware 2.0 (QuackWorks)
- Długości i rozmiary: Przesunięcie do 10 pól, prosty odcinek od 12,5 mm
- Pojemność: 231 mm² przy wysokości 12 mm i szerokości 1; każde 6 mm wysokości dodaje 126 mm²
- Mocowanie: Otwory tylko w polach na końcach
- Druk: Płasko, bez podpór

| Wymiar | Wartość | Pewność | Źródło | Uwaga |
|---|---|---|---|---|
| Szerokość zewnętrzna ponad 25·w | 0,034 | z dokumentacji | Underware 2.0 (QuackWorks) | Kanał ma nominalnie 25,034 mm, więc dwa sąsiednie stykają się ściankami. |
| Strata szerokości wewnątrz | 6 | z dokumentacji | Underware 2.0 (QuackWorks) | Wnętrze przy dnie ma 19 mm na szerokość 1. |
| Dno | 3,5 | z dokumentacji | Underware 2.0 (QuackWorks) |  |
| Sufit pokrywy | 2 | z dokumentacji | Underware 2.0 (QuackWorks) |  |

### Y Channel (Forward, Turn)

- Status: tylko w katalogu
- Autor i licencja: Hands on Katie, BlackjackDuck, CC BY-NC-SA 4.0
- Źródło: Underware 2.0 (QuackWorks)
- Długości i rozmiary: Parametryczny
- Pojemność: 231 mm² przy wysokości 12 mm i szerokości 1; każde 6 mm wysokości dodaje 126 mm²
- Mocowanie: Otwory tylko w polach na końcach
- Druk: Płasko, bez podpór

| Wymiar | Wartość | Pewność | Źródło | Uwaga |
|---|---|---|---|---|
| Szerokość zewnętrzna ponad 25·w | 0,034 | z dokumentacji | Underware 2.0 (QuackWorks) | Kanał ma nominalnie 25,034 mm, więc dwa sąsiednie stykają się ściankami. |
| Strata szerokości wewnątrz | 6 | z dokumentacji | Underware 2.0 (QuackWorks) | Wnętrze przy dnie ma 19 mm na szerokość 1. |
| Dno | 3,5 | z dokumentacji | Underware 2.0 (QuackWorks) |  |
| Sufit pokrywy | 2 | z dokumentacji | Underware 2.0 (QuackWorks) |  |

### Branch Split Channel

- Status: tylko w katalogu
- Autor i licencja: Hands on Katie, BlackjackDuck, CC BY-NC-SA 4.0
- Źródło: Underware 2.0 (QuackWorks)
- Długości i rozmiary: Odgałęzienie 1–10 pól
- Pojemność: 231 mm² przy wysokości 12 mm i szerokości 1; każde 6 mm wysokości dodaje 126 mm²
- Mocowanie: Otwory tylko w polach na końcach
- Druk: Płasko, bez podpór

| Wymiar | Wartość | Pewność | Źródło | Uwaga |
|---|---|---|---|---|
| Szerokość zewnętrzna ponad 25·w | 0,034 | z dokumentacji | Underware 2.0 (QuackWorks) | Kanał ma nominalnie 25,034 mm, więc dwa sąsiednie stykają się ściankami. |
| Strata szerokości wewnątrz | 6 | z dokumentacji | Underware 2.0 (QuackWorks) | Wnętrze przy dnie ma 19 mm na szerokość 1. |
| Dno | 3,5 | z dokumentacji | Underware 2.0 (QuackWorks) |  |
| Sufit pokrywy | 2 | z dokumentacji | Underware 2.0 (QuackWorks) |  |

### Height Change Channel

- Status: tylko w katalogu
- Autor i licencja: Hands on Katie, BlackjackDuck, CC BY-NC-SA 4.0
- Źródło: Underware 2.0 (QuackWorks)
- Długości i rozmiary: Od 3 pól; dwie wysokości
- Pojemność: 231 mm² przy wysokości 12 mm i szerokości 1; każde 6 mm wysokości dodaje 126 mm²
- Mocowanie: Threaded Snap Connector w każdym polu osi; w kodzie także wkręt, magnes i mała śruba
- Druk: Płasko, bez podpór

| Wymiar | Wartość | Pewność | Źródło | Uwaga |
|---|---|---|---|---|
| Szerokość zewnętrzna ponad 25·w | 0,034 | z dokumentacji | Underware 2.0 (QuackWorks) | Kanał ma nominalnie 25,034 mm, więc dwa sąsiednie stykają się ściankami. |
| Strata szerokości wewnątrz | 6 | z dokumentacji | Underware 2.0 (QuackWorks) | Wnętrze przy dnie ma 19 mm na szerokość 1. |
| Dno | 3,5 | z dokumentacji | Underware 2.0 (QuackWorks) |  |
| Sufit pokrywy | 2 | z dokumentacji | Underware 2.0 (QuackWorks) |  |

### Transition Channel

- Status: tylko w katalogu
- Autor i licencja: Hands on Katie, BlackjackDuck, CC BY-NC-SA 4.0
- Źródło: Underware 2.0 (QuackWorks)
- Długości i rozmiary: Od 3 pól; dwie szerokości i wysokości
- Pojemność: 231 mm² przy wysokości 12 mm i szerokości 1; każde 6 mm wysokości dodaje 126 mm²
- Mocowanie: Threaded Snap Connector w każdym polu osi; w kodzie także wkręt, magnes i mała śruba
- Druk: Płasko, bez podpór

| Wymiar | Wartość | Pewność | Źródło | Uwaga |
|---|---|---|---|---|
| Szerokość zewnętrzna ponad 25·w | 0,034 | z dokumentacji | Underware 2.0 (QuackWorks) | Kanał ma nominalnie 25,034 mm, więc dwa sąsiednie stykają się ściankami. |
| Strata szerokości wewnątrz | 6 | z dokumentacji | Underware 2.0 (QuackWorks) | Wnętrze przy dnie ma 19 mm na szerokość 1. |
| Dno | 3,5 | z dokumentacji | Underware 2.0 (QuackWorks) |  |
| Sufit pokrywy | 2 | z dokumentacji | Underware 2.0 (QuackWorks) |  |

### Mitered Channel (Top)

- Status: tylko w katalogu
- Autor i licencja: Hands on Katie, BlackjackDuck, CC BY-NC-SA 4.0
- Źródło: Underware 2.0 (QuackWorks)
- Długości i rozmiary: Parametryczny
- Pojemność: 231 mm² przy wysokości 12 mm i szerokości 1; każde 6 mm wysokości dodaje 126 mm²
- Mocowanie: Sama pokrywa
- Druk: Płasko, bez podpór

| Wymiar | Wartość | Pewność | Źródło | Uwaga |
|---|---|---|---|---|
| Szerokość zewnętrzna ponad 25·w | 0,034 | z dokumentacji | Underware 2.0 (QuackWorks) | Kanał ma nominalnie 25,034 mm, więc dwa sąsiednie stykają się ściankami. |
| Strata szerokości wewnątrz | 6 | z dokumentacji | Underware 2.0 (QuackWorks) | Wnętrze przy dnie ma 19 mm na szerokość 1. |
| Dno | 3,5 | z dokumentacji | Underware 2.0 (QuackWorks) |  |
| Sufit pokrywy | 2 | z dokumentacji | Underware 2.0 (QuackWorks) |  |

### Desk Edge Channel (w przygotowaniu)

- Status: zapowiedziana, brak plików
- Autor i licencja: Hands on Katie, BlackjackDuck, CC BY-NC-SA 4.0
- Źródło: Underware 2.0 (QuackWorks)
- Długości i rozmiary: nieustalone
- Pojemność: 231 mm² przy wysokości 12 mm i szerokości 1; każde 6 mm wysokości dodaje 126 mm²
- Mocowanie: nieustalone
- Druk: Płasko, bez podpór

### Underware Cable Spool

- Status: używana przez planer
- Autor i licencja: JoshPrints, MakerWorld Exclusive License
- Źródło: Underware Cable Spool
- Długości i rozmiary: 3 × 3 pól
- Pojemność: Autor nie podaje; planer szacuje z wymiarów
- Mocowanie: Threaded Snap Connector, jak kanały
- Druk: Podpory są w pliku autora
- Uwaga: Na nadmiar kabla. Wysokość oceniona ze zdjęć, więc zmierz swój wydruk.

| Wymiar | Wartość | Pewność | Źródło | Uwaga |
|---|---|---|---|---|
| Głębokość w polach | 3 | z dokumentacji | Underware Cable Spool | Obie szpule zajmują 3 pola w głąb, razem z prostym kanałem. Autor nazywa je 3×3 i 3×6. |
| Wysokość | 27 | założony | Underware Cable Spool | Autor nie podaje wysokości. Oceniona z podglądu 3D na stronie, zmierz swój wydruk. |
| Ścianka | 2 | założony | Underware Cable Spool | Ścianka jak w kanale. |
| Rdzeń, promień | 5 | założony | Underware Cable Spool | Promień trzpienia, ze zdjęcia. |
| Wypełnienie kablem | 0,7 | założony | GridRoute | Ręcznie nawinięty kabel nie wypełnia szpuli w całości. Autor nie podaje, ile kabla mieści. |
| Dopuszczalne ogrzanie [°C] | 15 | założony | GridRoute | O ile stopni może się ogrzać ścianka szpuli przy pełnym obciążeniu. PLA mięknie około 55°C. |
| Masa [g] | 35 | z dokumentacji | Underware Cable Spool | Z profilu druku autora. |

### Underware Cable Spool [3x6]

- Status: używana przez planer
- Autor i licencja: JoshPrints, MakerWorld Exclusive License
- Źródło: Underware Cable Spool [3x6]
- Długości i rozmiary: 3 × 6 pól
- Pojemność: Autor nie podaje; planer szacuje z wymiarów
- Mocowanie: Threaded Snap Connector, jak kanały
- Druk: Podpory są w pliku autora
- Uwaga: Na nadmiar kabla. Wysokość oceniona ze zdjęć, więc zmierz swój wydruk.

| Wymiar | Wartość | Pewność | Źródło | Uwaga |
|---|---|---|---|---|
| Głębokość w polach | 3 | z dokumentacji | Underware Cable Spool | Obie szpule zajmują 3 pola w głąb, razem z prostym kanałem. Autor nazywa je 3×3 i 3×6. |
| Wysokość | 27 | założony | Underware Cable Spool | Autor nie podaje wysokości. Oceniona z podglądu 3D na stronie, zmierz swój wydruk. |
| Ścianka | 2 | założony | Underware Cable Spool | Ścianka jak w kanale. |
| Rdzeń, promień | 5 | założony | Underware Cable Spool | Promień trzpienia, ze zdjęcia. |
| Wypełnienie kablem | 0,7 | założony | GridRoute | Ręcznie nawinięty kabel nie wypełnia szpuli w całości. Autor nie podaje, ile kabla mieści. |
| Dopuszczalne ogrzanie [°C] | 15 | założony | GridRoute | O ile stopni może się ogrzać ścianka szpuli przy pełnym obciążeniu. PLA mięknie około 55°C. |
| Masa [g] | 74 | z dokumentacji | Underware Cable Spool [3x6] | Z profilu druku autora. |

### MultiBuild Cable Management

- Status: zapowiedziana, brak plików
- Autor i licencja: MultiBuild, MultiBuild License
- Źródło: Roadmap
- Długości i rozmiary: nieznane
- Pojemność: nieznane
- Mocowanie: nieznane
- Druk: nieznane
- Uwaga: Zapowiedziane w planach razem z generatorem, najpierw jako beta dla członków.

## Uchwyty

### Item Holder

- Status: używana przez planer
- Autor i licencja: Hands on Katie, BlackjackDuck, CC BY-NC-SA 4.0
- Źródło: Underware 2.0 (QuackWorks)
- Długości i rozmiary: Wymiar wnętrza co 0,1 mm
- Pojemność: Jedno urządzenie
- Mocowanie: Threaded Snap co 25 mm, wyśrodkowane na tylnej ściance
- Druk: Pionowo, dnem na stole
- Uwaga: Długie urządzenia trzymają dwie takie same połówki.

| Wymiar | Wartość | Pewność | Źródło | Uwaga |
|---|---|---|---|---|
| Tylna ścianka | 3,59 | z dokumentacji | Underware 2.0 (QuackWorks) |  |

### Cable Drag Chain for Adjustable Height Desk

- Status: używana przez planer
- Autor i licencja: user_78182441 (MakerWorld), sprawdź na stronie modelu / check the model page
- Źródło: Cable Drag Chain for Adjustable Height Desk
- Długości i rozmiary: Dowolna liczba ogniw
- Pojemność: Światło 30 × 19 mm
- Mocowanie: Góra na 4 wkręty, dół taśmą dwustronną do nogi biurka
- Druk: jak w pliku
- Uwaga: Do biurka regulowanego. Wtyczka musi przejść przez ogniwo, dlatego kable z większymi wtyczkami dostają osłonę na rzep.

| Wymiar | Wartość | Pewność | Źródło | Uwaga |
|---|---|---|---|---|
| Szerokość wewnątrz | 30 | z dokumentacji | Cable Drag Chain for Adjustable Height Desk | Z opisu modelu widocznego w wyszukiwarce. Pliku nie zmierzono. |
| Wysokość wewnątrz | 19 | z dokumentacji | Cable Drag Chain for Adjustable Height Desk |  |
| Szerokość zewnętrzna | 42 | z dokumentacji | Cable Drag Chain for Adjustable Height Desk |  |
| Wysokość zewnętrzna | 26 | z dokumentacji | Cable Drag Chain for Adjustable Height Desk |  |
| Rozstaw osi ogniw | 35 | z dokumentacji | Cable Drag Chain for Adjustable Height Desk | Odległość między osiami ogniw. |
| Długość ogniwa | 55 | założony | GridRoute | Długość całego ogniwa z zawiasem. Autor podaje tylko rozstaw osi. |
| Obrys podstaw | 50 | założony | GridRoute | Obrys podstaw łańcucha. Sprawdź w pliku przed drukiem. |
| Wkręty w górnej podstawie | 4 | z dokumentacji | Cable Drag Chain for Adjustable Height Desk | Otwory w górnej podstawie. |
| Długość wkręta | 20 | założony | GridRoute | Wkręt przechodzi przez podstawę i oczko płytki (6,4 mm), a w blat wchodzi ok. 9 mm. |
| Zapasowe ogniwa | 2 | założony | GridRoute | Zapasowe ogniwa na łuk łańcucha. |

### Hooks

- Status: tylko w katalogu
- Autor i licencja: Hands on Katie, BlackjackDuck, CC BY-NC-SA 4.0
- Źródło: Underware 2.0 (QuackWorks)
- Długości i rozmiary: Parametryczny
- Pojemność: zależnie od parametrów
- Mocowanie: Multiconnect
- Druk: Płasko, bez podpór

### Cable Loop Holder

- Status: tylko w katalogu
- Autor i licencja: Hands on Katie, BlackjackDuck, CC BY-NC-SA 4.0
- Źródło: Underware 2.0 (QuackWorks)
- Długości i rozmiary: Parametryczny
- Pojemność: zależnie od parametrów
- Mocowanie: Multiconnect
- Druk: Płasko, bez podpór

### Snap Keyhole

- Status: tylko w katalogu
- Autor i licencja: Hands on Katie, BlackjackDuck, CC BY-NC-SA 4.0
- Źródło: Underware 2.0 (QuackWorks)
- Długości i rozmiary: Parametryczny
- Pojemność: zależnie od parametrów
- Mocowanie: Threaded Snap
- Druk: Płasko, bez podpór
- Uwaga: Dobry do listwy z otworami do wieszania; sprawdź rozstaw otworów.

## Źródła

- [Original Octagon Plate Generator](https://multibuild.io/tools/octagon-plate-generator-pro): MultiBuild, MultiBuild License
- [Core Parts Documentation](https://docs.multibuild.io/beginner-section/core-parts-documentation): MultiBuild, MultiBuild License
- [Plate mounting](https://multibuild.io/knowledge-hub/plate-mounting-1007): MultiBuild, MultiBuild License
- [Roadmap](https://multibuild.io/knowledge-hub/roadmap-1012): MultiBuild, MultiBuild License
- [multiboard-parametric-stacked](https://github.com/asciipip/multiboard-parametric-stacked): asciipip, brak pliku licencji / no licence file
- [Underware 2.0 (QuackWorks)](https://github.com/AndyLevesque/QuackWorks): Hands on Katie, BlackjackDuck, CC BY-NC-SA 4.0
- [Underware 2.0 User Documentation](https://docs.superhuman.com/@andylevesque/underware/underware-2-0-user-documentation-1): Hands on Katie, BlackjackDuck, CC BY-NC-SA 4.0
- [Cable Drag Chain for Adjustable Height Desk](https://makerworld.com/en/models/430223): user_78182441 (MakerWorld), sprawdź na stronie modelu / check the model page
- [Underware Cable Spool](https://makerworld.com/en/models/1419947-underware-cable-spool): JoshPrints, MakerWorld Exclusive License
- [Underware Cable Spool [3x6]](https://makerworld.com/en/models/1539678-underware-cable-spool-3x6): JoshPrints, MakerWorld Exclusive License
- [Radius of curvature for flexible cables (HD 516)](https://nexans.fr/.rest/eservice/dam/v1/file/223982/RADIUS%20CURVES%20%20FOR%20%20FLEXIBLE%20%20RUBBER%20CABLES%20%20table%20HD516.pdf): Nexans, dane techniczne / technical data
- [IEC 60228, class 5 conductors](https://www.bayka.de/en/service/technical-information/conductor-resistance): IEC, dane techniczne / technical data
