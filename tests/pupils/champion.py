side = 1

while True:
    if (line_left() or line_right()) and distance() > 20:
        back(100)
        wait(0.1)
        right(80)
        wait(0.1)
    elif distance() < 80:
        forward(100)
    elif distance_left() < 80:
        side = -1
        motors(70, 100)
    elif distance_right() < 80:
        side = 1
        motors(100, 70)
    else:
        motors(80 * side, -80 * side)
