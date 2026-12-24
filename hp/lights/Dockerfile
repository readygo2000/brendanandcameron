FROM python:3.12-slim
RUN pip install --no-cache-dir --disable-pip-version-check python-kasa==0.13.0 tinytuya==1.22.0 && python -c 'import kasa, tinytuya; assert hasattr(tinytuya.OutletDevice, "set_value")'
