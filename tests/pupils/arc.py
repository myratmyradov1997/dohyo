while True:
    if distance() < 80:
        forward(100)
    elif distance_left() < 80:
        motors(50, 100)
    elif distance_right() < 80:
        motors(100, 50)
    else:
        right(50)
