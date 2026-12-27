side = 1
while True:
    front = distance()
    l = distance_left()
    r = distance_right()
    if (line_left() or line_right()) and front > 20:
        back(100)
        wait(0.12)
        motors(80 * side, -80 * side)
        wait(0.15)
    elif front < 80:
        if l < r and not touch():
            motors(85, 100)
        elif r < l and not touch():
            motors(100, 85)
        else:
            forward(100)
    elif l < 80:
        side = -1
        left(70)
    elif r < 80:
        side = 1
        right(70)
    else:
        motors(65 * side, -65 * side)
