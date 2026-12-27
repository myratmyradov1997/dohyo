while True:
    if line_left() or line_right():
        back(100)
        wait(0.2)
        right(70)
        wait(0.2)
    elif distance() < 80:
        forward(100)
    else:
        right(35)
